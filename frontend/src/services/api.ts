import {
  CreateProjectPayload,
  HealthResponse,
  JobInfo,
  ProjectData,
} from "../types/project";

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
  } catch {
    // ignore JSON parse errors
  }
  return `${fallback} (HTTP ${res.status})`;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error("Backend offline");
  return res.json();
}

export async function listProjects(): Promise<ProjectData[]> {
  const res = await fetch("/api/projects");
  if (!res.ok) throw new Error(await parseError(res, "Không thể tải danh sách dự án"));
  return res.json();
}

export async function getProject(projectId: string): Promise<ProjectData> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`);
  if (!res.ok) throw new Error(await parseError(res, "Không tìm thấy dự án"));
  return res.json();
}

export async function createProject(
  payload: CreateProjectPayload
): Promise<ProjectData> {
  const form = new FormData();
  form.append("title", payload.title);
  form.append("audio", payload.audio);
  if (payload.lyricsText?.trim()) {
    form.append("lyrics_text", payload.lyricsText.trim());
  }
  if (payload.lyricsFile) {
    form.append("lyrics_file", payload.lyricsFile);
  }
  if (payload.background) {
    form.append("background", payload.background);
  }

  const res = await fetch("/api/projects", {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error(await parseError(res, "Tạo dự án thất bại"));
  return res.json();
}

export async function saveProject(project: ProjectData): Promise<ProjectData> {
  const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(project),
  });
  if (!res.ok) throw new Error(await parseError(res, "Lưu dự án thất bại"));
  return res.json();
}

export async function uploadBackground(
  projectId: string,
  file: File
): Promise<ProjectData> {
  const form = new FormData();
  form.append("background", file);
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/background`,
    { method: "POST", body: form }
  );
  if (!res.ok) throw new Error(await parseError(res, "Đổi hình nền thất bại"));
  return res.json();
}

export async function uploadLogo(
  projectId: string,
  file: File
): Promise<ProjectData> {
  const form = new FormData();
  form.append("logo", file);
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/logo`,
    { method: "POST", body: form }
  );
  if (!res.ok) throw new Error(await parseError(res, "Tải logo thất bại"));
  return res.json();
}

export async function triggerSeparate(projectId: string): Promise<JobInfo> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/separate`,
    { method: "POST" }
  );
  if (!res.ok) throw new Error(await parseError(res, "Không thể tách giọng"));
  return res.json();
}

export async function triggerAlign(
  projectId: string,
  options?: { language?: string; model_size?: string; lyrics_text?: string }
): Promise<JobInfo> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/align`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(options ?? {}),
    }
  );
  if (!res.ok) throw new Error(await parseError(res, "Không thể căn chỉnh lời"));
  return res.json();
}

export async function triggerRender(
  projectId: string,
  options?: {
    use_instrumental?: boolean;
    lead_in?: number;
    enable_visualizer?: boolean;
  }
): Promise<JobInfo> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/render`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(options ?? {}),
    }
  );
  if (!res.ok) throw new Error(await parseError(res, "Không thể render video"));
  return res.json();
}

export async function exportAss(
  projectId: string
): Promise<{ status: string; file: string; url: string }> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/export-ass`,
    { method: "POST" }
  );
  if (!res.ok) throw new Error(await parseError(res, "Xuất file .ass thất bại"));
  return res.json();
}

export function subscribeJobEvents(
  jobId: string,
  onEvent: (job: JobInfo) => void,
  onError?: (err: Event) => void
): () => void {
  const es = new EventSource(`/api/jobs/${encodeURIComponent(jobId)}/events`);

  const handleMessage = (ev: MessageEvent) => {
    try {
      const parsed = JSON.parse(ev.data) as JobInfo;
      onEvent(parsed);
      if (parsed.status === "completed" || parsed.status === "failed") {
        es.close();
      }
    } catch {
      // ignore malformed payload
    }
  };

  es.addEventListener("progress", handleMessage as EventListener);
  es.addEventListener("completed", handleMessage as EventListener);
  es.addEventListener("failed", handleMessage as EventListener);
  es.onmessage = handleMessage;
  es.onerror = (err) => {
    onError?.(err);
    es.close();
  };

  return () => es.close();
}
