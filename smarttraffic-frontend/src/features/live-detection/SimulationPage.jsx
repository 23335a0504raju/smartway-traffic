import { useEffect, useRef, useState } from 'react';
import { FiActivity, FiPause, FiPlay, FiSave, FiSquare } from 'react-icons/fi';
import SnapshotImage from '../../shared/SnapshotImage';
import { Badge, Button, Modal, Page, Panel, inputClass } from '../../shared/ui';
import { apiError, apiFetch } from '../../shared/api';
import { sanitizeReport } from '../../shared/sanitize';
import { sumCounts, vehicleCounts as toPairs } from '../../shared/traffic';

const ALERT_MESSAGES = {
    sent: 'Alert sent.',
    partial: 'Alert only partly sent: one of email or WhatsApp failed.',
    failed: 'The alert could not be sent. Contact the responders directly.',
    skipped: 'No alert sent: email and WhatsApp are not set up.',
    already_sent: 'An alert for this video was already sent, so it was not repeated.',
};

const SimulationPage = () => {
    const [videos, setVideos] = useState([]);
    const [selectedVideo, setSelectedVideo] = useState('');
    const [currentVideoId, setCurrentVideoId] = useState(null);
    const [status, setStatus] = useState('idle'); // idle, running, completed, paused
    const [frameSrc, setFrameSrc] = useState(null);
    const [vehicleCounts, setVehicleCounts] = useState({});
    const [evtSource, setEvtSource] = useState(null);
    const [finalCounts, setFinalCounts] = useState(null);
    const [aiReport, setAiReport] = useState(null);
    const [alertStatus, setAlertStatus] = useState(null);
    const [verdict, setVerdict] = useState(null); // the server's decision, known after saving
    const [isSaved, setIsSaved] = useState(false);
    const [snapshotPath, setSnapshotPath] = useState(null);
    const [isPaused, setIsPaused] = useState(false);
    const [session, setSession] = useState(null); // names the run, for pausing it
    const [pauseExpired, setPauseExpired] = useState(false);

    const latestMetricsRef = useRef({}); // capture metadata stream

    useEffect(() => {
        apiFetch('/api/videos')
            .then(res => res.json())
            .then(data => { if (Array.isArray(data)) setVideos(data); })
            .catch(err => console.error("Failed to load videos", err));
    }, []);

    // Auto-save when status becomes completed and we have data
    // Auto-save removed. Now manual.


    // close the stream if the user leaves the page
    useEffect(() => () => evtSource?.close(), [evtSource]);

    const handleStartSimulation = () => {
        if (!selectedVideo) return;
        setStatus('running');
        setFinalCounts(null);
        setAiReport(null);
        setAlertStatus(null);
        setVerdict(null);
        setIsSaved(false);
        setIsPaused(false);
        setSession(null);
        setPauseExpired(false);
        setVehicleCounts({});
        setSnapshotPath(null);
        latestMetricsRef.current = {}; // Reset metrics

        // Find video object to get filename
        const videoObj = videos.find(v => v.id === selectedVideo);
        if (!videoObj) return;

        setCurrentVideoId(videoObj.id);

        startLiveDetection(videoObj.id);
    };

    const startLiveDetection = async (videoId) => {
        // The AI engine only opens a stream with a short-lived link signed by the backend
        let ticket;
        try {
            const res = await apiFetch(`/api/videos/${videoId}/stream-ticket`, { method: 'POST' });
            if (!res.ok) throw new Error(await apiError(res, 'Could not start the analysis'));
            ticket = await res.json();
        } catch (err) {
            setStatus('idle');
            alert(err.message);
            return;
        }

        const query = new URLSearchParams(ticket);
        const source = new EventSource(`${import.meta.env.VITE_AI_ENGINE_URL}/api/live-detect-sse/?${query}`);
        setEvtSource(source);

        source.onopen = () => {

        };

        source.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);

                if (data.error) {
                    console.error("AI Error:", data.error);
                    source.close();
                    setStatus('idle');
                    alert(`AI Error: ${data.error}`);
                    return;
                }

                if (data.completed) {

                    source.close();
                    setEvtSource(null);
                    // Store clean vehicle counts + accident metadata separately
                    setFinalCounts({
                        // Pure numeric vehicle counts only
                        ...(data.counts || {}),
                        // Accident metadata stored under clear keys
                        _emergency: data.emergency || false,
                        _accident_type: data.accident_type || null,
                        _severity: data.severity || null,
                        _max_vehicles: data.max_vehicles,
                    });
                    setPauseExpired(Boolean(data.pause_expired));
                    setSnapshotPath(data.snapshot_path || null);
                    setStatus('completed');
                } else {
                    latestMetricsRef.current = {
                        emergency: data.emergency,
                        accident_type: data.accident_type,
                        severity: data.severity,
                        max_vehicles: data.max_vehicles
                    };
                    setSession(data.session);
                    // a frame already on its way when Pause was pressed is still shown
                    setFrameSrc("data:image/jpeg;base64," + data.frame);
                    setVehicleCounts(data.counts || {});
                    if (data.snapshot_path) setSnapshotPath(data.snapshot_path);
                }
            } catch (e) {
                console.error("SSE Parse Error", e);
            }
        };

        source.onerror = () => {
            source.close();
            setEvtSource(null);
            setStatus('idle');
            alert('Lost connection to the AI engine. Try again in a moment.');
        };
    };

    // Pauses the analysis on the server, not only the picture on screen
    const togglePause = async () => {
        const action = isPaused ? 'resume' : 'pause';
        const query = new URLSearchParams({ session, action });
        const res = await fetch(`${import.meta.env.VITE_AI_ENGINE_URL}/api/live-detect-control/?${query}`, { method: 'POST' })
            .catch(() => null);
        if (!res?.ok) return alert(`Could not ${action} the analysis.`);
        setIsPaused(!isPaused);
    };

    const handleStop = () => {
        if (evtSource) {
            evtSource.close();
            setEvtSource(null);
        }
        // setFrameSrc(null); // Optional: decide if manual stop clears it. Let's keep it visible for result review.

        // Manual Stop: Merge counts with captured metadata
        setFinalCounts({
            ...(vehicleCounts || {}),
            _emergency: latestMetricsRef.current.emergency || false,
            _accident_type: latestMetricsRef.current.accident_type || null,
            _severity: latestMetricsRef.current.severity || null,
            _max_vehicles: latestMetricsRef.current.max_vehicles,
        });

        setStatus('completed');
    };

    const [saving, setSaving] = useState(false); // Add Loading State

    const handleSaveResults = () => {
        if (!currentVideoId || !finalCounts) return;

        setSaving(true); // Start Loading


        // Build a clean payload: strip internal _metadata keys from vehicle counts
        const vehicleCountsOnly = Object.fromEntries(
            Object.entries(finalCounts || {}).filter(([k]) => !k.startsWith('_'))
        );
        const accidentMeta = {
            emergency: finalCounts?._emergency || false,
            accident_type: finalCounts?._accident_type || null,
            severity: finalCounts?._severity || null,
            max_vehicles: finalCounts?._max_vehicles,
        };

        apiFetch(`/api/videos/${currentVideoId}/analysis`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                analysis_summary: { ...vehicleCountsOnly, ...accidentMeta },
                snapshot_path: snapshotPath
            })
        })
            .then(async res => {
                if (!res.ok) throw new Error(await apiError(res, 'Failed to save results'));
                return res.json();
            })
            .then(data => {
                setIsSaved(true);
                setAlertStatus(data.alert_status);
                setVerdict(data.video?.analysis_summary?.verification || null);
                // Show the report modal immediately (Results Pop-up)
                if (data.ai_report) {
                    setAiReport(data.ai_report);
                } else {
                    setAiReport("No textual report generated.");
                }
            })
            .catch(err => {
                console.error("Failed to save", err);
                alert(err.message);
            })
            .finally(() => {
                setSaving(false); // Stop Loading
            });
    };

    const running = status === 'running';
    const pairs = toPairs(vehicleCounts);
    const flagged = finalCounts && (finalCounts._emergency || finalCounts._accident_type || finalCounts.ACCIDENT > 0);
    const seenNothing = finalCounts && sumCounts(toPairs(finalCounts)) === 0;
    let outcome = flagged
        ? { tone: 'bg-warning-soft text-warning', text: 'Possible incident. Saving checks it with AI.' }
        : seenNothing
            ? { tone: 'bg-warning-soft text-warning', text: 'No vehicles were recognised in this footage, so the model could not judge it. This is not a sign that the road is clear. Saving still has the video checked by AI for an accident.' }
            : { tone: 'bg-surface-2 text-fg', text: 'Nothing suspicious seen by the model. Saving checks it with AI.' };
    if (verdict) {
        outcome = {
            confirmed: { tone: 'bg-danger-soft text-danger', text: `Accident confirmed: ${verdict.type?.toLowerCase()}${verdict.severity ? `, ${verdict.severity.toLowerCase()} severity` : ''}. ${verdict.reason}` },
            clear: { tone: 'bg-success-soft text-success', text: `No accident. ${verdict.reason}` },
            unavailable: { tone: 'bg-warning-soft text-warning', text: 'Needs review: the AI check was not available. No alert was sent.' },
        }[verdict.status];
    }

    return (
        <Page title="Live detection" description="Watch the model detect and track vehicles frame by frame.">
            <div className="grid items-start gap-3 lg:grid-cols-[1fr_300px]">
                <div className="relative grid aspect-video place-items-center overflow-hidden rounded-xl bg-black">
                    {frameSrc ? <img src={frameSrc} alt="Video with detected vehicles" className="h-full w-full object-contain" />
                        : <div className="flex flex-col items-center gap-3 px-6 text-center text-sm text-white/60">
                            <FiActivity size={32} className={running ? 'animate-pulse' : ''} />
                            {running ? 'Connecting to the AI engine...' : 'Choose a video and press Start'}
                        </div>}
                </div>
                <div className="space-y-3">
                    <Panel title="Source">
                        <div className="space-y-3">
                            <select className={inputClass} value={selectedVideo} disabled={running} aria-label="Video to analyze" onChange={(e) => setSelectedVideo(e.target.value)}>
                                <option value="">Choose a video</option>
                                {videos.map(v => <option key={v.id} value={v.id}>{v.filename} ({v.road_name || 'Unknown road'})</option>)}
                            </select>
                            {running ? (
                                <div className="grid grid-cols-2 gap-2">
                                    <Button variant="secondary" icon={isPaused ? <FiPlay /> : <FiPause />} disabled={!session} onClick={togglePause}>{isPaused ? 'Resume' : 'Pause'}</Button>
                                    <Button variant="danger" icon={<FiSquare />} onClick={handleStop}>Stop</Button>
                                </div>
                            ) : (
                                <Button className="w-full" icon={<FiPlay />} disabled={!selectedVideo} onClick={handleStartSimulation}>Start detection</Button>
                            )}
                        </div>
                    </Panel>
                    <Panel title="Detected so far">
                        {pairs.length ? (
                            <dl className="space-y-2 text-sm">
                                {pairs.map(([type, n]) => <div key={type} className="flex justify-between"><dt className="capitalize text-muted">{type}</dt><dd className="font-semibold tabular-nums">{n}</dd></div>)}
                                <div className="flex justify-between border-t border-line pt-2"><dt className="font-medium">Total</dt><dd className="font-semibold tabular-nums">{sumCounts(pairs)}</dd></div>
                            </dl>
                        ) : <p className="text-sm text-muted">Vehicle counts appear here as they are detected.</p>}
                    </Panel>
                </div>
            </div>

            {status === 'completed' && (
                <Modal title="Detection results" subtitle={isSaved ? 'Saved' : 'Not saved yet'} onClose={() => setStatus('idle')}
                    footer={<>
                        <Button variant="secondary" onClick={() => setStatus('idle')}>Close</Button>
                        {!isSaved && <Button icon={<FiSave />} loading={saving} onClick={handleSaveResults}>{saving ? 'Generating report...' : 'Save and generate report'}</Button>}
                    </>}>
                    {pauseExpired && <p className="text-sm text-muted">Paused for too long, so detection stopped here.</p>}
                    <div role="status" className={`rounded-lg p-4 text-sm font-semibold ${outcome.tone}`}>{outcome.text}</div>
                    <div className="flex flex-wrap gap-2">
                        {toPairs(finalCounts).map(([type, n]) => <Badge key={type}><span className="capitalize">{type}</span><b className="text-fg">{n}</b></Badge>)}
                    </div>
                    {alertStatus && <p role="status" className="text-sm font-medium">{ALERT_MESSAGES[alertStatus]}</p>}
                    {snapshotPath && <SnapshotImage path={snapshotPath} alt="Snapshot from the video" className="w-full rounded-lg" />}
                    {isSaved
                        ? <div className="report-content border-t border-line pt-4" dangerouslySetInnerHTML={{ __html: sanitizeReport(aiReport || 'No report was generated.') }} />
                        : <p className="text-sm text-muted">Saving has the video checked by AI, stores the results, writes a report, and sends alerts if an accident is confirmed.</p>}
                </Modal>
            )}
        </Page>
    );
};

export default SimulationPage;
