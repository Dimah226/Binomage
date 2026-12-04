import ParrainPhoto from './ParrainPhoto';

// Carte « résultat » : un(e) filleul(e) et le parrain/la marraine qui lui est attribué(e).
function BinoResult({ photo, nomFilleule, nomParrain, contact, chambre, icone, sexe }) {
    return (
        <article className="dj-panel rg-bino">
            <div className="rg-bino-photo">
                <ParrainPhoto photo={photo} alt="Photo du parrain" />
            </div>
            <div className="rg-bino-info">
                <h3>{nomFilleule}</h3>
                <div className="rg-bino-parrain">
                    <small>{sexe === "F" ? 'Marraine' : 'Parrain'}</small>
                    <b>{nomParrain}</b>
                </div>
                <div className="rg-bino-meta">
                    <span><i className="bx bx-phone" aria-hidden="true"></i>{contact}</span>
                    <span><i className="bx bx-home-alt" aria-hidden="true"></i>{chambre}</span>
                </div>
            </div>
            {icone && <i className={`bx ${icone} rg-bino-icon`} aria-hidden="true"></i>}
        </article>
    );
}

export default BinoResult;
