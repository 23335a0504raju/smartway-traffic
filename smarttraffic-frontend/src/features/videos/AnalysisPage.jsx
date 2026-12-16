import { useCallback, useEffect, useRef, useState } from 'react';
import { FiTrash2, FiUploadCloud } from 'react-icons/fi';
import { useToast } from '../../shared/Toast';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Loading, Page, Panel, inputClass, usePagination } from '../../shared/ui';
import { useAuth } from '../auth';
import { TrafficModal } from '../traffic';
import { apiError, apiFetch } from '../../shared/api';
import { formatDateTime, isAnalyzing, isCounting, isPhoto, locationOf, needsReview, statusBadge, vehicleCounts } from '../../shared/traffic';

const emptyForm = { file: null, pincode: '', city: '', state: '', country: 'India', road_name: '', address_line: '', email: '' };

const UploadForm = ({ onUploaded }) => {
  const notify = useToast();
  const { user, access } = useAuth();
  // admins can only send alerts to their own address
  const ownEmailOnly = access.role !== 'super_admin';
  const fileInput = useRef();
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const onPincode = async (e) => {
    const pin = e.target.value.replace(/\D/g, '').slice(0, 6);
    setForm((f) => ({ ...f, pincode: pin }));
    if (pin.length !== 6) return;
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
      const office = (await res.json())?.[0]?.PostOffice?.[0];
      if (office) setForm((f) => ({ ...f, city: office.District, state: office.State, country: office.Country }));
    } catch (err) {
      console.error('Pincode lookup failed', err);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setUploading(true);
    const data = new FormData();
    for (const [key, value] of Object.entries(form)) if (key !== 'file') data.append(key, value);
    data.append('video', form.file);
    try {
      const res = await apiFetch('/api/videos', { method: 'POST', body: data });
      if (!res.ok) return notify(await apiError(res, 'Upload failed'), 'error');
      const body = await res.json();
      notify(body.message || 'Video uploaded', /failed/i.test(body.message) ? 'error' : 'success');
      setForm(emptyForm);
      fileInput.current.value = '';
      onUploaded();
    } catch {
      notify('Could not reach the server', 'error');
    } finally {
      setUploading(false);
    }
  };

  const field = (label, key, props = {}) => (
    <Field label={label}><input className={inputClass} value={form[key]} onChange={set(key)} {...props} /></Field>
  );

  return (
    <Panel title="Upload footage" description="Video or image, up to 50 MB">
      <form onSubmit={submit} className="space-y-4">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-line px-4 py-6 text-center hover:bg-surface-2">
          <FiUploadCloud size={22} />
          <span className="max-w-full break-all text-sm font-medium">{form.file ? form.file.name : 'Choose a file'}</span>
          <input ref={fileInput} type="file" className="sr-only" accept=".mp4,.avi,.mov,.mkv,.webm,.jpg,.jpeg,.png,.webp,.bmp"
            onChange={(e) => setForm((f) => ({ ...f, file: e.target.files[0] || null }))} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          {field('Pincode', 'pincode', { onChange: onPincode, inputMode: 'numeric', required: true })}
          {field('City', 'city')}
          {field('State', 'state')}
          {field('Country', 'country')}
        </div>
        {field('Road name', 'road_name', { required: true })}
        {field('Full address', 'address_line', { required: true })}
        {field('Send alerts to', 'email', ownEmailOnly
          ? { type: 'email', value: user.email, disabled: true, onChange: undefined }
          : { type: 'email', required: true })}
        <Button type="submit" className="w-full" loading={uploading} disabled={!form.file}>
          {uploading ? 'Uploading...' : 'Upload and analyze'}
        </Button>
      </form>
    </Panel>
  );
};

const AnalysisPage = () => {
  const notify = useToast();
  const [videos, setVideos] = useState(null);
  const [error, setError] = useState(null);
  const [checking, setChecking] = useState(null);
  const [counting, setCounting] = useState(null); // id of the video being measured

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/videos');
      if (!res.ok) throw new Error(await apiError(res, 'Could not load videos'));
      setVideos(await res.json());
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // keep checking while an analysis or a count is running
  const analyzing = videos?.some((v) => isAnalyzing(v) || isCounting(v));
  useEffect(() => {
    if (!analyzing) return undefined;
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [analyzing, load]);

  const remove = async (video) => {
    if (!window.confirm(`Delete "${video.filename}"? This cannot be undone.`)) return;
    try {
      const res = await apiFetch(`/api/videos/${video.id}`, { method: 'DELETE' });
      if (!res.ok) return notify(await apiError(res, 'Delete failed'), 'error');
      notify('Video deleted');
      load();
    } catch {
      notify('Could not reach the server', 'error');
    }
  };

  const recheck = async (video) => {
    setChecking(video.id);
    try {
      const res = await apiFetch(`/api/videos/${video.id}/verify`, { method: 'POST' });
      if (!res.ok) return notify(await apiError(res, 'Could not check the video'), 'error');
      const { verification } = await res.json();
      notify(verification.status === 'unavailable' ? 'Still could not check it, try later' : 'Video checked');
      load();
    } catch {
      notify('Could not reach the server', 'error');
    } finally {
      setChecking(null);
    }
  };

  const { visible, pager } = usePagination(videos || [], 8);

  return (
    <Page title="Videos" description="Upload road footage and browse what has been analyzed."
      actions={<Button variant="secondary" onClick={load}>Refresh</Button>}>
      {videos?.some((v) => v.id === counting) && <TrafficModal video={videos.find((v) => v.id === counting)} onClose={() => setCounting(null)} onChanged={load} />}
      <div className="grid items-start gap-3 lg:grid-cols-[320px_1fr]">
        <UploadForm onUploaded={load} />
        <div className="min-w-0">
          {error ? <Card><ErrorState message={error} onRetry={load} /></Card>
            : !videos ? <Card><Loading label="Loading videos..." /></Card>
              : !videos.length ? <Card><EmptyState title="No videos yet">Uploaded footage will appear here.</EmptyState></Card>
                : (
                  <>
                    <Card className="divide-y divide-line">
                      {visible.map((v) => (
                        <div key={v.id} className="flex items-start gap-3 p-4">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="min-w-0 break-all text-sm font-medium">{v.filename}</span>
                              <Badge tone={statusBadge(v).tone}>{statusBadge(v).label}</Badge>
                            </div>
                            <div className="mt-1 text-xs text-muted">{locationOf(v)} · {formatDateTime(v.created_at)}{v.size_bytes ? ` · ${(v.size_bytes / 1048576).toFixed(1)} MB` : ''}</div>
                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                              {v.analysis_summary?.verification?.reason && <p className="w-full text-muted">{v.analysis_summary.verification.reason}</p>}
                              {vehicleCounts(v.analysis_summary).map(([type, n]) => <span key={type} className="capitalize text-muted">{type} <b className="tabular-nums text-fg">{n}</b></span>)}
                            </div>
                          </div>
                          {needsReview(v.analysis_summary) && <Button variant="secondary" size="sm" loading={checking === v.id} disabled={Boolean(checking)} onClick={() => recheck(v)}>Check again</Button>}
                          {!isPhoto(v) && <Button variant="secondary" size="sm" onClick={() => setCounting(v.id)}>{isCounting(v) ? 'Counting...' : 'Count traffic'}</Button>}
                          <Button variant="ghost" size="sm" onClick={() => remove(v)} aria-label={`Delete ${v.filename}`}><FiTrash2 size={16} /></Button>
                        </div>
                      ))}
                    </Card>
                    {pager}
                  </>
                )}
        </div>
      </div>
    </Page>
  );
};

export default AnalysisPage;
