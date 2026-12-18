import "./styles/layout/App.css";
import AppSidebar from "./components/layout/AppSidebar";
import SiteHeader from "./components/layout/SiteHeader";
import MobileTabBar from "./components/layout/MobileTabBar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { SearchProvider } from "./contexts/SearchContext";
import { PopularMoviesCacheProvider } from "./contexts/PopularMoviesCacheContext";
import { ImdbRatingsProvider } from "./contexts/ImdbRatingsContext";
import { LetterboxdRatingsProvider } from "./contexts/LetterboxdRatingsContext";
import { GoodreadsRatingsProvider } from "./contexts/GoodreadsRatingsContext";
import { StorygraphRatingsProvider } from "./features/ratings/storygraph/StorygraphRatingsContext";
import { Routes, Route, useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import Loader from "./components/layout/Loader";
import { AuthProvider } from "./contexts/AuthContext";
import { UserRatingsProvider } from "./contexts/UserRatingsContext";
import { UserLogsProvider } from "./contexts/UserLogsContext";
import { UserWatchlistProvider } from "./contexts/UserWatchlistContext";
import { UserBookLogsProvider } from "./contexts/UserBookLogsContext";
import { UserBookTbrProvider } from "./contexts/UserBookTbrContext";
import { UserBookRatingsProvider } from "./contexts/UserBookRatingsContext";
import { UserCoversProvider } from "./contexts/UserCoversContext";

// Each page is its own chunk, so first load only pulls the shell plus the
// page you land on instead of the whole app.
const Search = lazy(() => import("./pages/Search"));
const Trending = lazy(() => import("./pages/Trending"));
const MediaDetails = lazy(() => import("./pages/MediaDetails"));
const Person = lazy(() => import("./pages/Person"));
const BookDetails = lazy(() => import("./pages/BookDetails"));
const Ratings = lazy(() => import("./pages/Ratings"));
const Log = lazy(() => import("./pages/Log"));
const Calendar = lazy(() => import("./pages/Calendar"));
const Home = lazy(() => import("./pages/Home"));
const Watchlist = lazy(() => import("./pages/Watchlist"));
const AccountSettings = lazy(() => import("./pages/AccountSettings"));
const Lists = lazy(() => import("./pages/Lists"));
const ListView = lazy(() => import("./pages/ListView"));
const Discovery = lazy(() => import("./pages/Discovery"));
const SignIn = lazy(() =>
  import("./pages/SignIn").then((m) => ({ default: m.SignIn })),
);

// Once the first page is up, fetch the everyday pages' chunks in the
// background so tapping Log / Ratings / Watchlist doesn't wait on a download.
function usePrefetchPages() {
  useEffect(() => {
    const run = () => {
      import("./pages/Log");
      import("./pages/Ratings");
      import("./pages/Watchlist");
      import("./pages/Home");
      import("./pages/Lists");
      import("./pages/MediaDetails");
    };
    const w = window as any;
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 3000 });
      return () => w.cancelIdleCallback(id);
    }
    const t = setTimeout(run, 1500);
    return () => clearTimeout(t);
  }, []);
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function App() {
  usePrefetchPages();
  return (
    <div className="app-shell">
      <AuthProvider>
        <SearchProvider>
          <PopularMoviesCacheProvider>
            <ImdbRatingsProvider>
            <LetterboxdRatingsProvider>
            <GoodreadsRatingsProvider>
            <StorygraphRatingsProvider>
            <UserRatingsProvider>
              <UserLogsProvider>
                <UserWatchlistProvider>
                  <UserBookLogsProvider>
                    <UserBookTbrProvider>
                      <UserBookRatingsProvider>
                    <UserCoversProvider>
                    <ScrollToTop />
                    <SidebarProvider>
                      <AppSidebar />
                      <SidebarInset className="min-w-0 bg-transparent">
                        <SiteHeader />
                        <main className="main-content">
                          <Suspense fallback={<Loader />}>
                          <Routes>
                        <Route path="/" element={<Home></Home>}></Route>
                        <Route
                          path="/trending"
                          element={<Trending></Trending>}
                        ></Route>
                        <Route path="/discovery" element={<Discovery />} />
                        <Route
                          path="/search"
                          element={<Search></Search>}
                        ></Route>
                        <Route
                          path="/mediadetails/:mediaType/:tmdbId"
                          element={<MediaDetails></MediaDetails>}
                        />
                        <Route
                          path="/person/:personId"
                          element={<Person />}
                        />
                        <Route
                          path="/bookdetails/hardcover/:hardcoverId"
                          element={<BookDetails />}
                        />
                        <Route
                          path="/bookdetails/*"
                          element={<BookDetails></BookDetails>}
                        />
                        <Route path="/signin" element={<SignIn></SignIn>} />
                        <Route path="/ratings" element={<Ratings></Ratings>} />
                        <Route path="/log" element={<Log></Log>} />
                        <Route path="/calendar" element={<Calendar />} />
                        <Route
                          path="/watchlist"
                          element={<Watchlist></Watchlist>}
                        />
                        <Route
                          path="/account"
                          element={<AccountSettings></AccountSettings>}
                        />
                          <Route path="/lists" element={<Lists />} />
                          <Route path="/lists/:id" element={<ListView />} />
                          </Routes>
                          </Suspense>
                        </main>
                        <MobileTabBar />
                      </SidebarInset>
                    </SidebarProvider>
                    </UserCoversProvider>
                      </UserBookRatingsProvider>
                    </UserBookTbrProvider>
                  </UserBookLogsProvider>
                </UserWatchlistProvider>
              </UserLogsProvider>
            </UserRatingsProvider>
            </StorygraphRatingsProvider>
            </GoodreadsRatingsProvider>
            </LetterboxdRatingsProvider>
            </ImdbRatingsProvider>
          </PopularMoviesCacheProvider>
        </SearchProvider>
      </AuthProvider>
    </div>
  );
}

export default App;
