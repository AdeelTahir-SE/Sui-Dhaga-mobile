import { apiClient, isTokenExpired, storage, tryRefreshToken } from './client';
import { appendImage, MeasurementImageAsset } from './measurements.api';

export type AiMode = 'assistant' | 'designer';

export type AiCard =
  | {
      type: 'tailor_list';
      tailors: {
        id: string;
        shopName: string;
        rating: number;
        reviewCount?: number;
        city: string;
        priceFrom?: number;
        bannerUrl?: string;
        specialties?: string[];
      }[];
    }
  | { type: 'availability'; tailorId: string; date: string; slots: { time: string; available: boolean }[] }
  | {
      type: 'pending_action';
      actionId: string;
      tool: string;
      summary: string;
      confirmLabel: string;
      expiresAt: string;
      editableFields?: string[];
    }
  | { type: 'appointment'; appointmentId: string; tailorName: string; dateTime: string; status: string }
  | {
      type: 'order';
      orderId: string;
      tailorName: string;
      itemName: string;
      status: string;
      totalAmount?: number;
      estimatedDelivery?: string;
    }
  | { type: 'order_status'; orderId: string; status: string; timeline: { status: string; at: string }[] }
  | {
      type: 'measurement_summary';
      measurementId?: string;
      profileName: string;
      unit: string;
      values: Record<string, number>;
    }
  | {
      type: 'design';
      designId?: string;
      title: string;
      subtitle?: string;
      imageUrl: string;
      tags: string[];
      priceEstimate?: number;
      itemName?: string;
      status: 'ready' | 'generating';
    }
  | { type: 'fabric_list'; fabrics: { id: string; name: string; pricePerMeter?: number; imageUrl?: string }[] }
  | {
      type: 'estimate';
      garment: string;
      fabricMeters: { main: number; lining?: number; dupatta?: number };
      stitchingPkr?: { min: number; max: number };
    };

export type AiUiAction =
  | { type: 'navigate'; screen: string; params?: Record<string, string> }
  | { type: 'open_ai_measurement_scan' }
  | { type: 'switch_mode'; mode: AiMode };

export interface AiMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  text: string;
  imageUrl?: string | null;
  cards?: AiCard[];
  suggestions?: string[];
  uiActions?: AiUiAction[];
  createdAt: string;
}

export interface AiSession {
  id: string;
  title: string;
  mode: AiMode;
  lastMessageSnippet: string | null;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AiSessionDetail {
  id: string;
  title: string;
  mode: AiMode;
  messages: AiMessage[];
}

export interface AiChatResult {
  sessionId: string;
  sessionTitle: string;
  userMessage: AiMessage;
  assistantMessage: AiMessage;
}

export type AiActionStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired' | 'failed';

export interface AiChatInput {
  mode: AiMode;
  message?: string;
  sessionId?: string;
  image?: MeasurementImageAsset;
  signal?: AbortSignal;
}

export const aiAssistantApi = {
  async chat({ image, signal, ...body }: AiChatInput) {
    if (!image) {
      return apiClient<AiChatResult>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify(body),
        signal,
      });
    }

    // apiClient doesn't refresh and retry multipart uploads on a 401, so refresh first.
    if (isTokenExpired(await storage.getToken())) await tryRefreshToken();

    const form = new FormData();
    form.append('mode', body.mode);
    if (body.message) form.append('message', body.message);
    if (body.sessionId) form.append('sessionId', body.sessionId);
    await appendImage(form, 'image', image, 'inspiration.jpg');
    return apiClient<AiChatResult>('/ai/chat', {
      method: 'POST',
      body: form,
      timeoutMs: 150000,
      signal,
    });
  },

  async getSessions() {
    return apiClient<AiSession[]>('/ai/sessions', {
      method: 'GET',
      params: { limit: 50 },
      skipCache: true,
    });
  },

  async getSession(id: string, signal?: AbortSignal) {
    return apiClient<AiSessionDetail>(`/ai/sessions/${id}`, { method: 'GET', skipCache: true, signal });
  },

  async deleteSession(id: string) {
    return apiClient<{ deleted: number }>(`/ai/sessions/${id}`, { method: 'DELETE' });
  },

  async clearSessions() {
    return apiClient<{ deleted: number }>('/ai/sessions', { method: 'DELETE' });
  },

  async getAction(id: string) {
    return apiClient<{ id: string; status: AiActionStatus; expiresAt: string }>(`/ai/actions/${id}`, {
      method: 'GET',
      skipCache: true,
    });
  },

  async confirmAction(id: string) {
    return apiClient<{ assistantMessage: AiMessage }>(`/ai/actions/${id}/confirm`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async cancelAction(id: string) {
    return apiClient(`/ai/actions/${id}/cancel`, { method: 'POST', body: JSON.stringify({}) });
  },
};
