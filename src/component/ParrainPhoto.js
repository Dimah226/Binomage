import { useState } from "react";

const DEFAULT_PHOTO = "/images/image.jpg";

// Photo d'un parrain : celle qui lui est rattachée (champ `photo`), sinon une silhouette.
// Le lien ne passe plus par le numéro : une nouvelle liste ne réutilise jamais une ancienne photo.
function ParrainPhoto({ photo, className, alt = "Photo du parrain" }) {
  const [failed, setFailed] = useState(null);
  const src = photo && failed !== photo ? `/photos/${photo}` : DEFAULT_PHOTO;
  return <img className={className} src={src} alt={alt} onError={() => photo && setFailed(photo)} />;
}

export default ParrainPhoto;
