import ParrainPhoto from './ParrainPhoto';
import meduse from "../images/logo23.png";

// Carte « résultat » : un(e) filleul(e) et le parrain/la marraine qui lui est attribué(e).
function BinoResult({ id, nomFilleule, nomParrain, contact, chambre, icone, sexe }) {
    return (
        <div className="container bino-card">
            <div className="row justify-content-center">
                <div className="col-8 col-md-6">
                    <div className="jelly-card">
                        <div className="card py-3">
                            <div className="row">
                                <div className="col-10 col-md-4 col-lg-3 jelly-bloc text-center text-md-start">
                                    <img src={meduse} className="card-img-top card-pic slowfloat2s" alt="" />
                                </div>
                                <div className="card-content-bino">
                                    <div className="card-body">
                                        <div className="image">
                                            <ParrainPhoto id={id} alt="Photo du parrain" />
                                        </div>
                                        <div className="info">
                                            <h5 className="card-title">{nomFilleule}</h5>
                                            <div className="line"></div>
                                            <h1 className="card-text">{sexe === "F" ? 'Marraine :' : 'Parrain :'} <span>{nomParrain}</span></h1>
                                            <h1 className="card-text">Contact : <span>{contact}</span></h1>
                                            <h1 className="card-text">Chambre : <span>{chambre}</span></h1>
                                            <i className={`fas fa-disease slowfloat3s bx ${icone}`}></i>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default BinoResult;
