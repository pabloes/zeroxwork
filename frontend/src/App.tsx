import React, {ReactNode, Suspense, useEffect} from 'react';
import { BrowserRouter as Router, Route, Routes,Navigate } from 'react-router-dom';
import Header from "./components/Header";
import Footer from "./components/Footer";
import CookieBanner from "./components/CookieBanner";
import {AuthProvider, useAuth} from "./context/AuthContext";
import {LanguageProvider} from "./i18n/LanguageProvider";
import {useTranslation} from "./i18n";
import {pageRoutes} from "./services/routes";

const App: React.FC = () => {
    return (<LanguageProvider>
        <AuthProvider>
        <Router>
            <div className="app-container">
                <Header />
                <div className="main-content">
                    {/* Las paginas llegan en su propio trozo (services/routes.ts),
                        asi que hay un momento entre la ruta y su codigo. */}
                    <Suspense fallback={<PageLoading />}>
                    <Routes>
                        {pageRoutes.map(({RouteElement, path, props, auth}, index)=>( <Route  key={index} path={path} element={<>
                            {auth ? <PrivateRoute>
                                    <RouteElement {...props} />
                                </PrivateRoute>
                                : <>
                                    <RouteElement {...props} />
                                </>}
                        </>
                        } />))}
                    </Routes>
                    </Suspense>
                </div>
                <Footer/>
                <CookieBanner/>
            </div>
        </Router>
        </AuthProvider>
        </LanguageProvider>
    );
};

export default App;

// Lo que se ve mientras viaja el trozo de la pagina. Dentro de
// LanguageProvider, asi que habla el idioma del lector.
function PageLoading() {
    const { t } = useTranslation();
    return <div className="uk-text-center uk-padding">{t("common.loading")}</div>;
}

function PrivateRoute({ children }: { children: ReactNode }) {
    const { isAuthenticated, isAuthResolved } = useAuth();
    const { t } = useTranslation();
    useEffect(()=>{
        if(isAuthResolved && isAuthenticated !== undefined && !isAuthenticated){
            alert(t("auth.login_required"))
        }
    },[isAuthResolved])
    return (
        (isAuthenticated || !isAuthResolved) ? children : <Navigate to="/login" />
    );
}
