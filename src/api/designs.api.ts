import { apiClient, isTokenExpired, storage, tryRefreshToken } from './client';
import { appendImage, MeasurementImageAsset } from './measurements.api';
import { DesignItem } from '../types/api';

export interface CreateDesignPayload {
  name: string;
  description?: string;
  imageUrl?: string;
  garmentType?: string;
  fabric?: string;
  color?: string;
  tags?: string[];
  prompt?: string;
}

export interface GenerateDesignInput {
  prompt: string;
  category?: string;
  style?: string;
  occasion?: string;
  colorPreference?: string;
  image?: MeasurementImageAsset;
}

export const designsApi = {
  async getDesigns() {
    return apiClient<DesignItem[]>('/designs', {
      method: 'GET',
    });
  },

  async getMyDesigns() {
    return apiClient<DesignItem[]>('/designs/my', {
      method: 'GET',
    });
  },

  async getTemplates() {
    return apiClient<DesignItem[]>('/designs/templates', {
      method: 'GET',
    });
  },

  async getDesignById(id: string) {
    return apiClient<DesignItem>(`/designs/${id}`, {
      method: 'GET',
    });
  },

  async createDesign(payload: CreateDesignPayload) {
    return apiClient<DesignItem>('/designs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /** Generates and saves a design. With an image, the backend redesigns that garment. */
  async generateAiDesign({ image, ...fields }: GenerateDesignInput) {
    // Always multipart: apiClient only applies timeoutMs to FormData, and doesn't refresh on a 401 for it.
    if (isTokenExpired(await storage.getToken())) await tryRefreshToken();

    const form = new FormData();
    form.append('mode', image ? 'image-to-design' : 'text-to-design');
    Object.entries(fields).forEach(([key, value]) => {
      if (value) form.append(key, value);
    });
    if (image) await appendImage(form, 'image', image, 'reference.jpg');

    return apiClient<{ id?: string; title?: string; imageUrl: string }>('/designs/generate', {
      method: 'POST',
      body: form,
      timeoutMs: 130000,
    });
  },
};
