import '../style/preloader.css';
import Svg from './svg';
import { useEffect, useRef } from 'react';

// Écran de démarrage : s'efface dès que la page est affichée (transition CSS).
function Preloader() {
    const ref = useRef(null);

    useEffect(() => {
        ref.current?.classList.add('loaded');
    }, []);

    return (
        <div className="preload" ref={ref}>
            <Svg />
            <p className="text">BINOMAGE</p>
        </div>
    );
}

export default Preloader;
