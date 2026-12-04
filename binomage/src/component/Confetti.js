import { useMemo } from "react";

const COLORS = ["#6c5cff", "#00c2ff", "#2ee6a6", "#ffd166", "#ff6bd6", "#ffffff"];

// Pluie de confettis en pur CSS (aucune lib) : chaque pièce a sa trajectoire aléatoire.
function Confetti({ count = 44 }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        left: Math.random() * 100,
        x: (Math.random() - 0.5) * 220,
        r: (Math.random() - 0.5) * 1080,
        d: 1.8 + Math.random() * 1.6,
        delay: Math.random() * 0.5,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      })),
    [count]
  );

  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            left: `${p.left}%`,
            background: p.color,
            "--x": `${p.x}px`,
            "--r": `${p.r}deg`,
            "--d": `${p.d}s`,
            "--delay": `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

export default Confetti;
