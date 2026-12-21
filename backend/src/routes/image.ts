import { Router, Request, Response } from 'express';
import multer from 'multer';
import fs, { writeFileSync } from 'fs';
import path from 'path';
import { prisma } from "../db";
import NodeClam from 'clamscan';
import {authenticateApiKey, verifyToken} from "../middleware/authMiddleware"; // Import NodeClam
import rateLimit from 'express-rate-limit';
import crypto from "crypto";
import { ImageAnnotatorClient } from '@google-cloud/vision';
import {promisify} from "util";
import {Readable} from "stream";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const client = new ImageAnnotatorClient();
const calculateMD5 = (buffer: Buffer): string => {
    return crypto.createHash('md5').update(buffer).digest('hex');
};
const clamOptions = {
    removeInfected:true,
    clamscan: {
        //path:process.env.CLAMSCAN_BINARY, // Path to clamscan binary on your server
        db: null, // Path to a custom virus definition database
        scanArchives: true, // If true, scan archives (ex. zip, rar, tar, dmg, iso, etc...)
        active: false // If true, this module will consider using the clamscan binary
    },
    clamdscan: {
        socket: process.env.CLAM_AV_SOCKET_FILE||false, // Socket file for connecting via TCP
        host: process.env.CLAM_AV_HOST || false,
        port: process.env.CLAM_AV_PORT ? Number(process.env.CLAM_AV_PORT ) : false,
        timeout: 60000,
        localFallback: false, // Use local preferred binary to scan if socket/tcp fails
        active:true
      //  path: process.env.CLAMDSCAN_BINARY, // Path to the clamdscan binary on your server
    }
} as NodeClam.Options;
console.log("clamOptions",clamOptions);

let clamscan: NodeClam | null = null;
try {
    clamscan = await (new NodeClam().init(clamOptions));
    console.log("clamscan connection is OK");
} catch (err) {
    console.warn("ClamAV not available, uploads will skip virus scanning:", err.message);
}
const router = Router();
const uploadLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute window
    max: 30, // an article with several images uploads them in a row
    // per user when authenticated, per IP otherwise
    keyGenerator: (req: Request) => (req as any).user?.id ? `user:${(req as any).user.id}` : req.ip,
    message: { message: 'Too many uploads, please try again in a minute.' },
});

// Only raster images we can serve safely. SVG is excluded on purpose: it is XML
// and can carry scripts, and these files are served from our own origin.
const IMAGE_SIGNATURES: { ext: string; mime: string; matches: (b: Buffer) => boolean }[] = [
    { ext: 'jpg', mime: 'image/jpeg', matches: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    { ext: 'png', mime: 'image/png', matches: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    { ext: 'gif', mime: 'image/gif', matches: b => b.subarray(0, 6).toString('ascii').startsWith('GIF8') },
    { ext: 'webp', mime: 'image/webp', matches: b => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' },
    { ext: 'avif', mime: 'image/avif', matches: b => b.subarray(4, 8).toString('ascii') === 'ftyp' && ['avif', 'avis'].includes(b.subarray(8, 12).toString('ascii')) },
];

/** Image type read from the file's own bytes, not from its name. */
export function detectImageType(buffer: Buffer) {
    if (buffer.length < 12) return null;
    return IMAGE_SIGNATURES.find(sig => sig.matches(buffer)) ?? null;
}

// Configure multer for in-memory storage
const storage = multer.memoryStorage();
const upload = multer({ storage: storage, limits: { fileSize: 5 * 1024 * 1024 } }); // 5MB limit

/**
 * Everything that happens to an image between "bytes arrived" and "there is a
 * row in file_uploads": sniff the real type, virus scan, content scan, write to
 * disk (or straight to the banned folder), record it.
 *
 * Pulled out of the upload route so registration can store an avatar with it:
 * the account does not exist until the registration succeeds, so that path has
 * no token and cannot go through POST /images/upload, but the image still has
 * to pass exactly the same checks. One pipeline, two callers.
 */
export interface StoredImage {
    sha256: string;
    fileName: string;
    mimeType: string;
    banned: boolean;
    servedUrl: string;
}

/** An image refused before it was stored. Carries what the caller should answer. */
export class ImageRejected extends Error {
    constructor(public code: 'UNSUPPORTED_TYPE' | 'INFECTED', message: string, public viruses?: string[]) {
        super(message);
        this.name = 'ImageRejected';
    }
}

/**
 * What the content scan refuses, given SafeSearch's verdict.
 *
 * "racy" only counts at VERY_LIKELY. It misfires on drawings: an ordinary
 * neon comic page (fully dressed character, a city, a coffee) scores LIKELY,
 * and four of five such pages score POSSIBLE. Explicit content is "adult",
 * which stays at LIKELY, as does violence.
 */
export function mustBan(detections: any): boolean {
    const likely = (level: unknown) => level === 'LIKELY' || level === 'VERY_LIKELY';
    return likely(detections?.adult) || likely(detections?.violence) || detections?.racy === 'VERY_LIKELY';
}

export async function storeImageBuffer(buffer: Buffer, size: number, userId: number): Promise<StoredImage> {
    const imageType = detectImageType(buffer);
    if (!imageType) {
        throw new ImageRejected('UNSUPPORTED_TYPE', 'Unsupported file type. Allowed: JPEG, PNG, GIF, WebP and AVIF.');
    }

    if (clamscan) {
        const fileStream = new Readable();
        fileStream.push(buffer);
        fileStream.push(null);  // Signifies end of stream
        const { isInfected, viruses } = await clamscan.scanStream(fileStream);
        if (isInfected) {
            console.log('File is infected:', viruses);
            throw new ImageRejected('INFECTED', 'File is infected', viruses);
        }
    } else {
        console.warn("ClamAV not available, skipping virus scan for this upload");
    }

    const [result] = await client.safeSearchDetection(buffer);
    const detections = result.safeSearchAnnotation;
    const banned = mustBan(detections);

    const sha256Hash: string = calculateSHA256(buffer);
    // The same bytes may have been uploaded before: sha256Hash is unique, so a
    // second row is impossible and creating one used to fail the upload. The
    // row that exists is kept, with today's verdict, which also lets an image
    // the scan wrongly refused go through once the rule changes.
    const existing = await prisma.fileUpload.findUnique({
        where: { sha256Hash },
        select: { fileName: true },
    });
    // extension comes from the sniffed type, never from the uploaded name
    const fileName = existing?.fileName ?? `${sha256Hash}.${imageType.ext}`;
    const publicFilePath = path.join(__dirname, '../../public/user-uploaded-images', fileName);
    const bannedFilePath = path.join(__dirname, '../../public/banned-images', fileName);

    // the file lives in exactly one of the two folders
    const [keptPath, otherPath] = banned ? [bannedFilePath, publicFilePath] : [publicFilePath, bannedFilePath];
    ensureDirectoryExistence(keptPath);
    writeFileSync(keptPath, buffer);
    fs.rmSync(otherPath, { force: true });
    if (banned) {
        console.log(`Image ${sha256Hash} marked as banned due to inappropriate content, stored in ${bannedFilePath}`, detections);
    }

    await prisma.fileUpload.upsert({
        where: { sha256Hash },
        update: { banned },
        create: {
            userId,
            fileName,
            fileSize: size,
            md5Hash: calculateMD5(buffer),
            sha256Hash,
            status: 'completed',
            banned,
        }
    });

    return {
        sha256: sha256Hash,
        fileName,
        mimeType: imageType.mime,
        banned,
        servedUrl: `/api/images/user-uploaded-images/${fileName}`,
    };
}

const uploadHttpHandler = async (req: Request, res: Response) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded' });
    }

    try {
        const userId = parseInt(req.user.id); // Asumiendo que `req.user` tiene la información del usuario autenticado
        const stored = await storeImageBuffer(req.file.buffer, req.file.size, userId);

        res.status(200).json({
            message: 'File uploaded successfully and passed scan',
            sha256: stored.sha256,
            // Stored name (<sha256>.<ext>) and ban flag, so callers can build the
            // served URL without guessing the extension.
            fileName: stored.fileName,
            mimeType: stored.mimeType,
            banned: stored.banned,
            // what a client needs to embed the image. `url` and `servedUrl` are
            // the same path under two names: the editor reads one, the profile
            // form the other.
            url: stored.servedUrl,
            servedUrl: stored.servedUrl,
            filePageUrl: `/user-uploaded-images/${stored.sha256}`,
            fileUrl: `/user-uploaded-images/${req.file.originalname}`
        });
    } catch (error) {
        if (error instanceof ImageRejected) {
            return res.status(400).json({ message: error.message, ...(error.viruses ? { viruses: error.viruses } : {}) });
        }
        console.log("Error:", error);
        res.status(500).json({ message: 'Error uploading file', error: (error as any).message });
    }
}

router.post('/upload',verifyToken, uploadLimiter, upload.single('image'),uploadHttpHandler);
router.post('/upload-api', authenticateApiKey, uploadLimiter, upload.single('image'), uploadHttpHandler);

router.delete('/:id', verifyToken, async (req: Request, res: Response) => {
    const { id } = req.params;
    const userId = parseInt(req.user.id); // Asumiendo que `req.user` tiene la información del usuario autenticado

    try {
        // Verificar que el archivo existe y pertenece al usuario
        const file = await prisma.fileUpload.findUnique({
            where: { id: parseInt(id) },
        });

        if (!file) {
            return res.status(404).json({ message: 'File not found' });
        }

        if (file.userId !== userId) {
            return res.status(403).json({ message: 'You are not authorized to delete this file' });
        }

        // Eliminar archivo de la base de datos
        await prisma.fileUpload.delete({
            where: { id: parseInt(id) },
        });

        // Eliminar archivo físico del sistema (si es necesario)
        const filePath = path.join(__dirname, '../../public/user-uploaded-images', file.fileName);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        res.status(200).json({ message: 'File deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Error deleting file', error: error.message });
    }
});



router.get('/get-all', verifyToken, async (req: Request, res: Response) => {
    try {
        const userId = parseInt(req.user.id); // Asumiendo que `req.user` tiene la información del usuario autenticado

        const images = await prisma.fileUpload.findMany({
            // a refused image is not in the served folder: listing it only
            // puts a broken thumbnail in the picker
            where: { userId, banned: false },
            select: {
                id: true,
                fileName: true,
                sha256Hash: true,
                uploadDate: true,
                dangerous: true
            }
        });

        const imageList = images.map(image => ({
            ...image,
            id: image.id,
            fileName: image.fileName,
            fileUrl: `${req.protocol}://${req.get('host')}/api/images/user-uploaded-images/${image.fileName}`, // URL completa
            uploadDate: image.uploadDate,
            dangerous: image.dangerous
        }));

        res.json(imageList);
    } catch (error) {

        res.status(500).json({ message: 'Failed to load images.' });

    }
});

router.get('/file-status/:sha256', async (req: Request, res: Response) => {
    const { sha256 } = req.params;

    try {
        // Buscar archivo en la base de datos por sha256
        const file = await prisma.fileUpload.findUnique({
            where: { sha256Hash: sha256 }
        });

        if (!file) {
            return res.status(404).json({ message: 'File not found' });
        }

        // Verificar estado del análisis
        let analysisStatus = file.status;

        // Respuesta con información del archivo y estado de análisis
        res.status(200).json({
            sha256,
            ...file,
            status: analysisStatus
        });


    } catch (error) {
        res.status(500).json({ message: 'Error fetching file status', error: error.message });
    }
});
// Utility function to calculate SHA256 hash
function calculateSHA256(buffer: Buffer): string {

    return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Ensure directory exists before saving the file
function ensureDirectoryExistence(filePath: string): void {
    const dirname = path.dirname(filePath);
    if (!fs.existsSync(dirname)) {
        fs.mkdirSync(dirname, { recursive: true });
    }
}

export default router;
