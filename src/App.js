import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import Role from "./component/Role";
import Attente from "./component/Attente";
import PlayerName from "./component/PlayerName";
import Game from "./component/Game";
import Auth from "./component/Auth";
import Admin from "./component/Admin";
import Parrains from "./component/Parrains";
import { DoubleJeu, DoubleJeuHost } from "./component/DoubleJeu";
import { hasGroup, hasParrains, isAdmin } from "./utils/session";

// Laisse passer si `allowed()` est vrai, sinon redirige. Évalué à chaque affichage de la route.
function Guard({ allowed, to, children }) {
  const location = useLocation();
  const state = to === "/auth" ? { returnTo: location.pathname } : undefined;
  return allowed() ? children : <Navigate to={to} state={state} replace />;
}

function App() {
  return (
    <Router>
      <Routes>
        <Route
          path="/"
          element={<Role />}
        />
        <Route path="/auth" element={<Auth />} />
        <Route path="/table/:code?" element={<DoubleJeu />} />
        <Route path="/regie/tables/:code?" element={<Guard allowed={isAdmin} to="/auth"><DoubleJeuHost /></Guard>} />
        <Route
          path="/admin"
          element={
            <Guard allowed={isAdmin} to="/auth">
              <Admin />
            </Guard>
          }
        />
        <Route path="/admin/parrains" element={<Guard allowed={isAdmin} to="/auth"><Parrains /></Guard>} />
        <Route path="/player/name" element={<PlayerName />} />
        <Route path="/player/attente" element={<Guard allowed={hasGroup} to="/player/name"><Attente /></Guard>} />
        <Route
          path="/player/binomage"
          element={
            <Guard allowed={() => hasGroup() && hasParrains()} to="/player/attente">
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
