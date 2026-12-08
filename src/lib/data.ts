export interface Project {
  id: string;
  name: string;
  category: string;
  client: string;
  location: string;
  revision: string;
  status: 'In Design' | 'Approved' | 'Under Review' | 'Archived';
  engineer: {
    name: string;
    initials: string;
  };
  lastUpdated: string;
  fileCount: number;
  highValue: boolean;
  myProject: boolean;
  description: string;
}

export interface FileItem {
  id: string;
  name: string;
  folder: string;
  type: string;
  size: string;
  updatedAt: string;
  rendererType: 'pdf' | 'excel' | 'drawio' | 'plantuml' | 'image' | 'markdown' | 'text' | 'code' | 'download';
  renderEnabled: boolean;
  version: string;
  section: string;
  displayOrder: number;
  url?: string;
  content?: string;
  fileDataUrl?: string;
  fileBlobUrl?: string;
  source?: string;
  latencyMs?: number;
  cacheTier?: 'L1' | 'L2' | 'L3' | 'Fallback';
  mimeType?: string;
  storagePath?: string;
  cacheToken?: string;
}
