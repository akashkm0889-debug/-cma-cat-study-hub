
import { useCallback, useEffect, useMemo, useState } from "react";

const API_URL =
  "https://script.google.com/macros/s/AKfycbwDwF12HfxtTwc4PlFWLGNIUgKy6s-N6jT_cz3E5ZzZPx-eqsjYvnDVCePoxWGHWtYgBA/exec";

type DriveFile = {
  id: string;
  title: string;
  category: string;
  folderPath: string;
  mimeType: string;
  sizeBytes: number;
  lastUpdated: string;
  viewUrl: string;
  downloadUrl: string;
};

type ApiResponse = {
  success: boolean;
  rootFolder?: string;
  count?: number;
  lastSynced?: string;
  files?: DriveFile[];
  error?: string;
};

export default function MaterialsLibrary() {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("all");
  const [selectedChapter, setSelectedChapter] = useState("all");
  const [lastSynced, setLastSynced] = useState("");

  const loadFiles = useCallback(() => {
    setLoading(true);
    setError("");

    const callbackName =
      "cmaCatDriveCallback_" +
      Date.now() +
      "_" +
      Math.random().toString(36).slice(2);

    const script = document.createElement("script");
    const callbackWindow = window as unknown as Record<
      string,
      ((data: ApiResponse) => void) | undefined
    >;

    let timeoutId: number;

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      script.remove();
      delete callbackWindow[callbackName];
    };

    callbackWindow[callbackName] = (data: ApiResponse) => {
      cleanup();

      if (!data || !data.success || !Array.isArray(data.files)) {
        setError(data?.error || "Unable to load study materials.");
        setLoading(false);
        return;
      }

      setFiles(data.files);
      setLastSynced(data.lastSynced || "");
      setLoading(false);
    };

    script.onerror = () => {
      cleanup();
      setError("Unable to connect to Google Drive. Please try again.");
      setLoading(false);
    };

    script.src =
      API_URL +
      "?callback=" +
      encodeURIComponent(callbackName) +
      "&_=" +
      Date.now();

    timeoutId = window.setTimeout(() => {
      cleanup();
      setError("Google Drive connection timed out. Please try again.");
      setLoading(false);
    }, 20000);

    document.body.appendChild(script);
  }, []);

  useEffect(() => {
    loadFiles();

    const interval = window.setInterval(loadFiles, 5 * 60 * 1000);

    return () => window.clearInterval(interval);
  }, [loadFiles]);

  const subjects = useMemo(
    () =>
      Array.from(
        new Set(
          files.map((file) => file.folderPath.split(" / ")[0])
        )
      ).sort(),
    [files]
  );

  const chapters = useMemo(
    () =>
      Array.from(
        new Set(
          files
            .filter(
              (file) =>
                selectedSubject === "all" ||
                file.folderPath.split(" / ")[0] === selectedSubject
            )
            .map((file) => file.folderPath.split(" / ")[1] || "Other")
        )
      ).sort(),
    [files, selectedSubject]
  );

  const filteredFiles = useMemo(() => {
    return files.filter((file) => {
      const parts = file.folderPath.split(" / ");

      const matchesSubject =
        selectedSubject === "all" || parts[0] === selectedSubject;

      const matchesChapter =
        selectedChapter === "all" || parts[1] === selectedChapter;

      const searchText =
        `${file.title} ${file.category} ${file.folderPath}`.toLowerCase();

      const matchesSearch = searchText.includes(search.toLowerCase());

      return matchesSubject && matchesChapter && matchesSearch;
    });
  }, [files, selectedSubject, selectedChapter, search]);

  const formatSize = (bytes: number) => {
    if (!bytes) return "PDF";
    return `${(bytes / 1024).toFixed(0)} KB`;
  };

  return (
    <section className="materials-library">
      <style>{`
        .materials-library {
          width: 100%;
          margin-top: 28px;
          color: var(--color, inherit);
        }

        .materials-toolbar {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 12px;
          margin: 22px 0;
        }

        .materials-control {
          width: 100%;
          min-width: 0;
          padding: 13px 14px;
          border: 1px solid var(--border-color, #d9dee8);
          border-radius: 10px;
          background: var(--card-background, #fff);
          color: inherit;
          font: inherit;
        }

        .materials-status {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          margin: 16px 0;
          font-size: 14px;
          color: var(--muted-color, #64748b);
        }

        .materials-refresh {
          padding: 10px 16px;
          border: 0;
          border-radius: 9px;
          background: var(--primary-color, #2563eb);
          color: white;
          font-weight: 600;
          cursor: pointer;
        }

        .materials-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
          gap: 16px;
        }

        .material-card {
          padding: 20px;
          border: 1px solid var(--border-color, #e2e8f0);
          border-radius: 14px;
          background: var(--card-background, #fff);
          display: flex;
          flex-direction: column;
          gap: 12px;
          min-width: 0;
        }

        .material-icon {
          font-size: 28px;
        }

        .material-card h3 {
          font-size: 16px;
          line-height: 1.5;
          overflow-wrap: anywhere;
          margin: 0;
        }

        .material-category {
          font-size: 13px;
          line-height: 1.5;
          color: var(--muted-color, #64748b);
        }

        .material-actions {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          margin-top: auto;
        }

        .material-actions a {
          flex: 1;
          text-align: center;
          padding: 10px;
          border-radius: 8px;
          text-decoration: none;
          font-size: 14px;
          font-weight: 600;
          background: var(--primary-color, #2563eb);
          color: white;
        }

        .material-actions a.download {
          background: var(--secondary-color, #0f766e);
        }

        .materials-message {
          padding: 28px 18px;
          text-align: center;
          border: 1px solid var(--border-color, #e2e8f0);
          border-radius: 12px;
          margin-top: 18px;
        }

        @media (max-width: 650px) {
          .materials-toolbar {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="materials-status">
        <div>
          <strong>{files.length}</strong> PDF resources available
          {lastSynced && (
            <div>
              Last synced: {new Date(lastSynced).toLocaleString("en-IN")}
            </div>
          )}
        </div>

        <button
          className="materials-refresh"
          onClick={loadFiles}
          disabled={loading}
        >
          {loading ? "Loading..." : "↻ Refresh"}
        </button>
      </div>

      <div className="materials-toolbar">
        <input
          className="materials-control"
          type="search"
          placeholder="Search study materials..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          className="materials-control"
          value={selectedSubject}
          onChange={(e) => {
            setSelectedSubject(e.target.value);
            setSelectedChapter("all");
          }}
        >
          <option value="all">All Subjects</option>
          {subjects.map((subject) => (
            <option key={subject} value={subject}>
              {subject}
            </option>
          ))}
        </select>

        <select
          className="materials-control"
          value={selectedChapter}
          onChange={(e) => setSelectedChapter(e.target.value)}
        >
          <option value="all">All Chapters</option>
          {chapters.map((chapter) => (
            <option key={chapter} value={chapter}>
              {chapter}
            </option>
          ))}
        </select>
      </div>

      {loading && files.length === 0 && (
        <div className="materials-message">
          Loading study materials from Google Drive...
        </div>
      )}

      {error && (
        <div className="materials-message" role="alert">
          <p>{error}</p>
          <button className="materials-refresh" onClick={loadFiles}>
            Try Again
          </button>
        </div>
      )}

      {!loading && !error && filteredFiles.length === 0 && (
        <div className="materials-message">
          No matching study materials found.
        </div>
      )}

      <div className="materials-grid">
        {filteredFiles.map((file) => (
          <article className="material-card" key={file.id}>
            <div className="material-icon">📄</div>

            <h3>{file.title}</h3>

            <div className="material-category">
              {file.folderPath}
            </div>

            <div className="material-category">
              {formatSize(file.sizeBytes)}
            </div>

            <div className="material-actions">
              <a
                href={file.viewUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Preview
              </a>

              <a
                className="download"
                href={file.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Download
              </a>
            </div>
          </article>
        ))}
      </div>

      <div className="materials-status">
        Showing {filteredFiles.length} of {files.length} PDFs
      </div>
    </section>
  );
}
