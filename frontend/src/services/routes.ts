import { lazy } from "react";

// Cada pagina en su propio trozo: quien entra a leer un articulo no se baja el
// editor, ni las wallets, ni el test de velocidad. Son import() a proposito y
// no imports de arriba -- un import normal aqui vuelve a meterlo todo en el
// trozo de entrada, que es justo lo que esto viene a deshacer. El <Suspense>
// que los espera esta en App.tsx.
const Landing = lazy(() => import("../pages/Landing"));
const BlogList = lazy(() => import("../pages/Blog/blog-list"));
const Tools = lazy(() => import("../pages/Tools"));
const ToolPage = lazy(() => import("../pages/ToolPage"));
const CreateTool = lazy(() => import("../pages/CreateTool"));
const EditTool = lazy(() => import("../pages/EditTool"));
const MyTools = lazy(() => import("../pages/MyTools"));
const Portfolio = lazy(() => import("../pages/Portfolio"));
const ProjectPage = lazy(() => import("../pages/Project"));
const CreateProject = lazy(() => import("../pages/CreateProject"));
const EditProject = lazy(() => import("../pages/EditProject"));
const MyProjects = lazy(() => import("../pages/MyProjects"));
const Member = lazy(() => import("../pages/Member"));
const Members = lazy(() => import("../pages/Members"));
const Register = lazy(() => import("../pages/Register"));
const ImageUploadPage = lazy(() => import("../pages/ImageUploadPage"));
const Login = lazy(() => import("../pages/Login"));
const BrainWallet = lazy(() => import("../pages/BrainWallet"));
const OldBrainWallet = lazy(() => import("../pages/OldBrainWallet"));
const MyImagesPage = lazy(() => import("../pages/MyImagesPage"));
const AccountPage = lazy(() => import("../pages/Account"));
const ImageUploadedPage = lazy(() => import("../pages/ImageUploadedPage"));
const VerifyEmail = lazy(() => import("../pages/VerifyEmail"));
const ForgotPassword = lazy(() => import("../pages/ForgotPassword"));
const ResetPassword = lazy(() => import("../pages/ResetPassword"));
const ConfirmEmail = lazy(() => import("../pages/ConfirmEmail"));
const Terms = lazy(() => import("../pages/Terms"));
const Privacy = lazy(() => import("../pages/Privacy"));
const CreateArticle = lazy(() => import("../pages/Blog/create-article"));
const ViewArticle = lazy(() => import("../pages/Blog/view-article"));
const EditArticle = lazy(() => import("../pages/Blog/edit-article"));
const MyArticles = lazy(() => import("../pages/Blog/my-articles"));
const SpeedTest = lazy(() => import("../pages/SpeedTest"));

export const pageRoutes = [
    {RouteElement:Landing, title:`Welcome`, path:`/`, props:{}},
    {RouteElement:BlogList, title:`Blog`, path:`/blog`, props:{}},
    {RouteElement:Tools, title:`Tools`, path:`/tools`, props:{}},
    {RouteElement:ToolPage, title:``, path:`/tools/:idOrSlug`, props:{}},
    {RouteElement:Portfolio, title:`Portfolio`, path:`/portfolio`, props:{}},
    {RouteElement:ProjectPage, title:``, path:`/portfolio/:idOrSlug`, props:{}},
    {RouteElement:Members, title:`Members`, path:`/members`, props:{}},
    {RouteElement:Member, title:``, path:`/member/:idOrHandle`, props:{}},
    {RouteElement:Register, title:`Register new account`, path:`/register`, props:{}},
    {RouteElement:ImageUploadPage, title:`Image upload`, path:`/image-upload`, props:{}, auth:true},
    {RouteElement:Login, title:`Login account`, path:`/login`, props:{}},
    {RouteElement:BrainWallet, title:`Brain Wallet`, path:`/brain-wallet`, props:{}},
    {RouteElement:BrainWallet, title:`Brain Wallet`, path:`/eth-brain-wallet`, props:{}},
    {RouteElement:OldBrainWallet, title:`(Old) Brain Wallet`, path:`/old-brain-wallet`, props:{}},
    {RouteElement:MyImagesPage, title:`My Images`, path:`/my-images`, props:{}, auth:true},
    {RouteElement:AccountPage, title:`Account`, path:`/account`, props:{}, auth:true},
    {RouteElement:ImageUploadedPage, title:`Uploaded image information`, path: `/uploaded-image-page/:sha256`, props: {}, auth:true},
    {RouteElement:VerifyEmail, title:"Verify Email", path:"/verify", props:{}},
    {RouteElement:ForgotPassword, title:"Forgot password", path:"/forgot-password", props:{}},
    {RouteElement:ResetPassword, title:"Choose a new password", path:"/reset-password", props:{}},
    {RouteElement:ConfirmEmail, title:"Confirm email change", path:"/confirm-email", props:{}},

    {RouteElement:Terms, title:"Terms and Conditions", path:"/terms", props:{}},
    {RouteElement:Privacy, title:"Privacy Policy", path:"/privacy", props:{}},

    {RouteElement:CreateArticle, title:"Create a new post", path:"/create-article", props:{}, auth:true},
    {RouteElement:ViewArticle, title:"", path:"/view-article/:id", props:{}, auth:false},
    {RouteElement:EditArticle, title:"", path:"/edit-article/:id", props:{}, auth:true},
    {RouteElement:MyArticles, title:"My articles", path:"/my-articles", props:{}, auth:true},

    {RouteElement:CreateProject, title:"Create a project", path:"/create-project", props:{}, auth:true},
    {RouteElement:EditProject, title:"", path:"/edit-project/:id", props:{}, auth:true},
    {RouteElement:MyProjects, title:"My projects", path:"/my-projects", props:{}, auth:true},

    {RouteElement:CreateTool, title:"Create a tool", path:"/create-tool", props:{}, auth:true},
    {RouteElement:EditTool, title:"", path:"/edit-tool/:id", props:{}, auth:true},
    {RouteElement:MyTools, title:"My tools", path:"/my-tools", props:{}, auth:true},

    {RouteElement:SpeedTest, title:"Speed Test", path:"/speed-test", props:{}},
]
