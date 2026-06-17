import { useEffect, useRef, useState } from "react";

const ACCEPTED = ["image/jpeg", "image/jpg", "image/png"];
const MAX_BYTES = 10 * 1024 * 1024;

export default function Dropzone({ onSearch, isLoading }) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [localError, setLocalError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef(null);
  const previewUrlRef = useRef("");

  const setPreview = (candidate) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const url = candidate ? URL.createObjectURL(candidate) : "";
    previewUrlRef.current = url;
    setPreviewUrl(url);
  };

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const validateAndSet = (candidate) => {
    setLocalError("");
    if (!candidate) return;
    if (!ACCEPTED.includes(candidate.type)) {
      setLocalError("Yalnızca JPG ve PNG görseller desteklenir.");
      return;
    }
    if (candidate.size > MAX_BYTES) {
      setLocalError("Görsel 10 MB'dan büyük. Lütfen daha küçük bir dosya seçin.");
      return;
    }
    setFile(candidate);
    setPreview(candidate);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    validateAndSet(dropped);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!file || isLoading) return;
    onSearch(file);
  };

  const clearFile = () => {
    setFile(null);
    setPreview(null);
    setLocalError("");
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <form className="uploader" onSubmit={handleSubmit}>
      <div
        className={`dropzone${isDragging ? " dropzone--active" : ""}${
          previewUrl ? " dropzone--has-preview" : ""
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
      >
        {previewUrl ? (
          <img className="dropzone__preview" src={previewUrl} alt="Seçilen önizleme" />
        ) : (
          <div className="dropzone__prompt">
            <div className="dropzone__icon" aria-hidden="true">📷</div>
            <p className="dropzone__title">Kıyafet fotoğrafını sürükleyip bırakın</p>
            <p className="dropzone__hint">
              veya tıklayarak seçin · JPG / PNG · en fazla 10 MB
            </p>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          onChange={(e) => validateAndSet(e.target.files?.[0])}
        />
      </div>

      {localError && <p className="form-error" role="alert">{localError}</p>}

      <div className="uploader__actions">
        <button type="submit" className="btn btn--primary" disabled={!file || isLoading}>
          {isLoading ? "Aranıyor…" : "Benzer ürünleri bul"}
        </button>
        {file && !isLoading && (
          <button type="button" className="btn btn--ghost" onClick={clearFile}>
            Temizle
          </button>
        )}
      </div>

      {file && (
        <p className="uploader__filename" title={file.name}>
          {file.name} · {(file.size / 1024).toFixed(0)} KB
        </p>
      )}
    </form>
  );
}
