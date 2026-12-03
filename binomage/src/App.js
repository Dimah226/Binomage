import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import Preloader from "./component/Preloader";
import Role from "./component/Role";
import Choose from "./component/Choose";
import PlayerName from "./component/PlayerName";
import Game from "./component/Game";
import Auth from "./component/Auth";
import Admin from "./component/Admin";
import { hasGroup, hasParrains, isAdmin } from "./utils/session";

// Laisse passer si `allowed()` est vrai, sinon redirige. Évalué à chaque affichage de la route.
function Guard({ allowed, to, children }) {
  return allowed() ? children : <Navigate to={to} replace />;
}

function App() {
  return (
    <Router>
      <Routes>
        <Route
          path="/"
          element={
            <>
              <Preloader />
              <Role />
            </>
          }
        />
        <Route path="/auth" element={<Auth />} />
        <Route
          path="/admin"
          element={
            <Guard allowed={isAdmin} to="/auth">
              <Admin />
            </Guard>
          }
        />
        <Route path="/player/name" element={<PlayerName />} />
        <Route
          path="/player/choose"
          element={
            <Guard allowed={hasGroup} to="/player/name">
              <Choose />
            </Guard>
          }
        />
        <Route
          path="/player/binomage"
          element={
            <Guard allowed={() => hasGroup() && hasParrains()} to="/player/choose">
              <Game />
            </Guard>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
