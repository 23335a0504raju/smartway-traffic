import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

/** Shows a private snapshot. A plain <img src> cannot send the login token. */
const SnapshotImage = ({ path, ...imgProps }) => {
    const name = path?.split(/[/\\]/).pop();
    const [image, setImage] = useState({ name: null, url: null });

    useEffect(() => {
        if (!name) return;
        const controller = new AbortController();
        let url = null;
        apiFetch(`/api/snapshots/${encodeURIComponent(name)}`, { signal: controller.signal })
            .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(res.status))))
            .then((blob) => {
                url = URL.createObjectURL(blob);
                setImage({ name, url });
            })
            .catch(() => { /* missing or not permitted: render nothing */ });
        return () => {
            controller.abort();
            if (url) URL.revokeObjectURL(url);
        };
    }, [name]);

    if (!image.url || image.name !== name) return null;
    return <img src={image.url} {...imgProps} />;
};

export default SnapshotImage;
