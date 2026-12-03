import { useState } from "react";

const FORMATS = ["jpg", "jpeg", "png"];
const DEFAULT_PHOTO = "/images/image.jpg";

// Photo d'un parrain : essaie /images/<Id>.jpg|jpeg|png, sinon image par défaut.
function ParrainPhoto({ id, className, alt = "Photo du parrain" }) {
  const [state, setState] = useState({ id, tried: 0 });
  const tried = state.id === id ? state.tried : 0; // repart de zéro si le parrain change
  const src = tried < FORMATS.length ? `/images/${id}.${FORMATS[tried]}` : DEFAULT_PHOTO;

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      onError={() => tried < FORMATS.length && setState({ id, tried: tried + 1 })}
    />
  );
}

export default ParrainPhoto;
