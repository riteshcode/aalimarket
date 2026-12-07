import { useState, useEffect } from 'react';
import { Camera, ScanText, X, Loader2 } from 'lucide-react';
import { adminApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { extractUrls } from '../AdminUi';
import { readPhotos, shrinkPhoto } from './readLabel';
import { parseLabel } from './parseLabel';

const MAX_LABELS = 3;

// One photo slot with a preview
function PhotoSlot({ file, label, onPick, onRemove }) {
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!file) return setPreview('');
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (file) {
    return (
      <div className="scan-slot has-photo">
        <img src={preview} alt="" />
        <button type="button" className="scan-slot__remove" onClick={onRemove} aria-label="Remove photo"><X size={14} /></button>
      </div>
    );
  }
  return (
    <label className="scan-slot">
      <Camera size={22} />
      <span>{label}</span>
      {/* no capture attribute: the phone asks "Camera or Gallery" */}
      <input type="file" accept="image/*" hidden onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ''; }} />
    </label>
  );
}

// Step 1 of "Scan product": take photos, read them on the phone, hand a draft to the product form
export default function ScanProduct({ onDraft }) {
  const toast = useToast();
  const [front, setFront] = useState(null);
  const [labels, setLabels] = useState([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  async function read() {
    setBusy(true);
    setProgress(0);
    try {
      const photos = [{ file: front, kind: 'front' }, ...labels.map((file) => ({ file, kind: 'label' }))];
      // Upload the (shrunk) front photo while OCR runs
      const upload = shrinkPhoto(front).then((blob) =>
        adminApi.upload([new File([blob], 'product.jpg', { type: 'image/jpeg' })])
      );
      const [lines, uploaded] = await Promise.all([readPhotos(photos, setProgress), upload]);
      const draft = parseLabel(lines);
      onDraft({ ...draft, images: extractUrls(uploaded.data).slice(0, 1) });
    } catch (err) {
      toast.error(err.message || 'Photo padh nahi paaye. Internet check karke dobara try karein.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <p className="muted small">
        Pack ki saaf photo lein — achchi roshni mein, seedha saamne se. Saada (white) background ho to product photo store mein bhi achchi dikhegi.
      </p>

      <div className="field">
        <span className="field__label">1. Saamne ki photo <em>store mein yahi dikhegi</em></span>
        <div className="scan-slots">
          <PhotoSlot file={front} label="Front photo" onPick={setFront} onRemove={() => setFront(null)} />
        </div>
      </div>

      <div className="field">
        <span className="field__label">2. Peeche / side ki photo <em>MRP aur weight wala hissa, optional</em></span>
        <div className="scan-slots">
          {labels.map((file, i) => (
            <PhotoSlot key={i} file={file} onRemove={() => setLabels(labels.filter((_, j) => j !== i))} />
          ))}
          {labels.length < MAX_LABELS && (
            <PhotoSlot label="Label photo" onPick={(f) => f && setLabels([...labels, f])} />
          )}
        </div>
      </div>

      {busy && (
        <div className="scan-progress" role="status">
          <div className="scan-progress__bar" style={{ width: `${Math.round(progress * 100)}%` }} />
          <span className="small muted">
            {progress === 0 ? 'Pehli baar thoda time lagega (language files load ho rahi hain)…' : `Padh rahe hain… ${Math.round(progress * 100)}%`}
          </span>
        </div>
      )}

      <div className="row-end">
        <button type="button" className="btn btn--primary" onClick={read} disabled={!front || busy}>
          {busy ? <Loader2 className="spin" size={18} /> : <ScanText size={18} />} {busy ? 'Padh rahe hain…' : 'Photo se details bharo'}
        </button>
      </div>
    </div>
  );
}
