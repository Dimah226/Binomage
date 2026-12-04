import avatars from "../avatars.json";

const positions = new Map(avatars.map(({ id }, index) => [
  id,
  `${(index % 3) * 50}% ${index < 3 ? 0 : 100}%`,
]));

export function Avatar({ id, fallback = "" }) {
  const position = positions.get(id);
  return position ? (
    <span className="dj-avatar dj-avatar-art" data-avatar={id} style={{ backgroundPosition: position }} aria-hidden="true" />
  ) : (
    <span className="dj-avatar" aria-hidden="true">{fallback}</span>
  );
}

export function AvatarPicker({ value, onChange }) {
  return (
    <fieldset className="dj-avatars">
      <legend>Ton avatar</legend>
      {avatars.map(({ id, label }) => (
        <label key={id}>
          <input type="radio" name="avatar" value={id} checked={value === id} onChange={() => onChange(id)} required />
          <Avatar id={id} />
          <span>{label}</span>
          {value === id && <i className="bx bx-check" aria-hidden="true" />}
        </label>
      ))}
    </fieldset>
  );
}
