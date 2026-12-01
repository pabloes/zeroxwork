import { env } from './config/env'; // Must be first — loads dotenv and validates secrets
import express from 'express';
import authRoutes from './routes/auth';
import options from "../adminjs/config";
import initializeDb, { prisma } from './db/index';
import path, {dirname} from "path";
import cors from 'cors';
import compression from 'compression';
import session from 'express-session';
import AdminJS from 'adminjs';
import AdminJSExpress from '@adminjs/express';
import {fileURLToPath} from "url";
import argon2 from 'argon2';
import imageRoutes from './routes/image';
import userRoutes from "./routes/user";
import walletRoutes from "./routes/wallet";
import blogRoutes from "./routes/blog";
import projectRoutes from './routes/project.js';
import toolRoutes from './routes/tool.js';
import publicApiRoutes from './routes/public-api.js';
import badgeRoutes from './routes/badge.js';
import discordRoutes from "./routes/discord";
import speedtestRoutes from "./routes/speedtest";
import logsRoutes from "./routes/logs";
import adminBackupRoutes from "./routes/admin-backup";
import { socialPreview } from "./routes/social-preview.js";
import { socialImageRoutes } from "./routes/social-image.js";
import { sitemapRoutes } from "./routes/sitemap.js";
import { ROLE } from './constants/roles';
import { installConsoleCapture } from './services/log-store';
import requestLogger from './middleware/requestLogger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// Keeps the "LOG_" prefix on console.log and mirrors every console call into
// the in-memory buffer served by /api/logs.
installConsoleCapture();
const run = async () => {
    await initializeDb();

    const app = express();
    app.set('trust proxy', 1);
    app.use(requestLogger);
    // El bundle de la SPA son megas de JavaScript y hoja de estilos que
    // salian en crudo: en movil con datos la pagina se quedaba en
    // "Cargando..." hasta agotar la paciencia. Nginx delante no comprime.
    // El speedtest se queda fuera a proposito, que ahi lo que se mide es
    // el ancho de banda de verdad y no la habilidad de gzip.
    app.use(compression({
        filter: (req, res) => {
            if (req.path.startsWith('/api/speedtest')) return false;
            return compression.filter(req, res);
        },
    }));
    // body-parser defaults to 100 kb, which a long article overruns: the author
    // then gets an HTML stack trace with a 413 and no idea why saving failed.
    const jsonBodyLimit = process.env.JSON_BODY_LIMIT || '2mb';
    app.use(express.json({ limit: jsonBodyLimit }));

    // Parsing fails before any route runs, so the route's own error handling
    // never sees it. Answer in JSON, which is what the frontend can read.
    // Registered here on purpose: Express only looks forward from the layer that
    // failed, so this catches express.json() and nothing further down.
    app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
        if (err?.type === 'entity.too.large') {
            return res.status(413).json({ error: `Request body too large (limit ${jsonBodyLimit}).` });
        }
        if (err?.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'Malformed JSON body' });
        }
        return next(err);
    });
    // The public, read-only API answers everybody, so it carries its own CORS
    // and is mounted before the site's own. It has to be this way round: the
    // site's CORS sends Allow-Credentials, and a browser refuses that header
    // next to a wildcard origin, so the two cannot both run on one response.
    app.use('/api/public', cors({ origin: '*', methods: ['GET'], credentials: false }), publicApiRoutes);

    // The member badge is a picture somebody else's page loads, so it belongs
    // on this side of the CORS line for the same reason the public API does.
    app.use('/api/badge', cors({ origin: '*', methods: ['GET'], credentials: false }), badgeRoutes);

    const allowedOrigins = process.env.NODE_ENV === 'production'
        ? ['https://zeroxwork.com', 'https://www.zeroxwork.com', 'https://zerox3.zeroxwork.com']
        : ['http://localhost:5173', 'http://localhost:3000'];

    app.use(cors({
        origin: allowedOrigins,
        allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
        credentials: true,
    }));
    app.use(
        session({
            secret: env.SESSION_SECRET,
            resave: false,
            saveUninitialized: false,
        })
    );
    const admin = new AdminJS(options);
    const router = AdminJSExpress.buildAuthenticatedRouter(admin, {
        authenticate: async (email, password) => {
            const userCount = await prisma.user.count();
            if(userCount === 0) return true;
            const user = await prisma.user.findFirst({where:{ email }});
            if(!user) return false;
            if(!await argon2.verify(user.password,password)){
                return false;
            }
            if (user.role !== ROLE.ADMIN) { // Verifica si el usuario es administrador
                return false;
            }
            return user;
        },
        cookiePassword: env.ADMIN_COOKIE_PASSWORD,
        // Un tope a los intentos de adivinar la contrasena de la unica cuenta
        // que lo lee todo, y que ahora puede descargar la base de datos
        // entera. Sin esto se podia probar sin limite. Diez intentos por IP;
        // cada intento reinicia la cuenta atras de un cuarto de hora, asi que
        // insistir no la acorta.
        maxRetries: { count: 10, duration: 15 * 60 },
    }, undefined );

    // Antes que el router de AdminJS, que se queda con todo lo que cuelga de
    // /admin. La descarga mira la misma sesion que AdminJS acaba de abrir, y
    // vuelve a comprobar el rol contra la base de datos en cada peticion.
    app.use(admin.options.rootPath, adminBackupRoutes);
    app.use(admin.options.rootPath, router);

    app.use('/api/images/user-uploaded-images', express.static('public/user-uploaded-images'));
    // Antes del router de imagenes, que se queda con todo lo que cuelga de
    // /api/images. Es la misma imagen en jpg, para la tarjeta de un enlace:
    // ver routes/social-image.ts.
    app.use('/api/images/social', socialImageRoutes());
    app.use('/api/auth', authRoutes);
    app.use('/api/images', imageRoutes);
    app.use('/api/user', userRoutes);
    app.use('/api/wallet', walletRoutes);
    app.use('/api/blog', blogRoutes);
    app.use('/api/projects', projectRoutes);
    app.use('/api/tools', toolRoutes);
    app.use('/api/speedtest', speedtestRoutes);
    app.use('/api/logs', logsRoutes);
    app.use('/api/discord', discordRoutes);

    const port = process.env.PORT || 3000;
    console.log("Listening...")
    const frontendDistPath = path.join(__dirname, '../../frontend/dist');

    // El indice de direcciones que el robots.txt anuncia. Antes del estatico
    // porque ahi no hay ningun sitemap.xml que servir, y antes del comodin
    // porque si no la peticion acabaria llevandose el index.html de la SPA.
    app.use(sitemapRoutes());

    // Vite le pone un hash en el nombre a todo lo que cuelga de /assets, asi
    // que el fichero nunca cambia de contenido: se puede guardar un ano sin
    // volver a preguntar. Por defecto express.static manda max-age=0 y el
    // navegador revalidaba el bundle entero en cada visita.
    app.use(express.static(frontendDistPath, {
        setHeaders: (res, filePath) => {
            if (filePath.includes(`${path.sep}assets${path.sep}`)) {
                res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            }
        },
    }));

    // El index.html con las etiquetas OpenGraph de la pieza que se pide, para
    // que un enlace compartido no se vea siempre con el logo de la portada.
    // Aqui y no antes: /portfolio/<algo>.jpg es un fichero de verdad y lo tiene
    // que servir el estatico. Lo que no tenga pieza detras cae al comodin.
    app.use(socialPreview(path.join(frontendDistPath, 'index.html')));

    app.get('*', (req, res) => {
        console.log("*", req.hostname, req.url)
        res.sendFile(path.join(frontendDistPath, 'index.html'));
    });

    app.listen(port, () => {
        console.log(`--->Running in port ${port}`);
    });
}

run()
    .finally(async () => {
        await prisma.$disconnect();
    });
