import { useEffect, useState } from 'react';
import { Button, Loading, Modal } from '../../shared/ui';
import { apiError, apiFetch } from '../../shared/api';
import { isCounting } from '../../shared/traffic';
import CountResults from './CountResults';
import LinePicker from './LinePicker';

const DEFAULT_LINE = [0, 0.6, 1, 0.6];

/** Draw a line on a video, count what crosses it, and read the results. */
const TrafficModal = ({ video, onClose, onChanged }) => {
    const traffic = video.analysis_summary?.traffic;
    const running = isCounting(video);
    const done = traffic?.status === 'done';
    const [redraw, setRedraw] = useState(false);
    const [frame, setFrame] = useState(null);
    const [line, setLine] = useState(traffic?.line || DEFAULT_LINE);
    const [error, setError] = useState(null);
    const [sending, setSending] = useState(false);
    const drawing = !running && (!done || redraw);

    useEffect(() => {
        if (!drawing || frame) return undefined;
        let cancelled = false;
        apiFetch(`/api/videos/${video.id}/frame`)
            .then(async (res) => {
                if (!res.ok) throw new Error(await apiError(res, 'Could not read the video'));
                const body = await res.json();
                if (!cancelled) setFrame(body);
            })
            .catch((err) => { if (!cancelled) setError(err.message); });
        return () => { cancelled = true; };
    }, [drawing, frame, video.id]);

    const count = async () => {
        setSending(true);
        setError(null);
        try {
            const res = await apiFetch(`/api/videos/${video.id}/count`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ line }),
            });
            if (!res.ok) throw new Error(await apiError(res, 'Could not start the count'));
            await onChanged();
            setRedraw(false);
        } catch (err) {
            setError(err.message);
        } finally {
            setSending(false);
        }
    };

    return (
        <Modal title="Count traffic" subtitle={video.filename} onClose={onClose}
            footer={<>
                <Button variant="secondary" onClick={onClose}>Close</Button>
                {done && !drawing && <Button variant="secondary" onClick={() => setRedraw(true)}>Draw the line again</Button>}
                {drawing && <Button disabled={!frame} loading={sending} onClick={count}>Count vehicles</Button>}
            </>}>
            {error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
            {running && <><Loading label="Counting vehicles..." /><p className="text-center text-xs text-muted">This can take several minutes on a free server. You can close this window.</p></>}
            {!running && traffic?.status === 'failed' && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{traffic.error}</p>}
            {drawing && (frame ? <LinePicker frame={frame} line={line} onChange={setLine} /> : !error && <Loading label="Loading the first frame..." />)}
            {done && !drawing && <CountResults traffic={traffic} videoId={video.id} />}
        </Modal>
    );
};

export default TrafficModal;
