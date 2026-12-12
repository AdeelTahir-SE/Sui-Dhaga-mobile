import { Platform } from 'react-native';
import { apiClient } from './client';
import { MeasurementItem } from '../types/api';

export type CreateMeasurementPayload = Omit<MeasurementItem, 'id' | 'createdAt' | 'updatedAt'>;

export interface MeasurementImageAsset {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
}

export interface PredictMeasurementsInput {
  frontImage: MeasurementImageAsset;
  sideImage: MeasurementImageAsset;
  /** e.g. "170cm" */
  height: string;
  /** e.g. "65kg" */
  weight: string;
  unit?: 'in' | 'cm';
  save?: boolean;
  title?: string;
  notes?: string;
}

export interface PredictedValue {
  cm: number;
  inches: number;
}

export interface PredictMeasurementsResult {
  subject: { height_cm: number; weight_kg: number; bmi: number };
  measurements: Record<string, PredictedValue>;
  profile: {
    unit: 'in' | 'cm';
    chest?: number;
    waist?: number;
    hips?: number;
    shoulder?: number;
    sleeveLength?: number;
    inseam?: number;
  };
  savedMeasurement?: MeasurementItem;
}

export async function appendImage(form: FormData, field: string, asset: MeasurementImageAsset, fallbackName: string) {
  let filename = asset.fileName || asset.uri.split('/').pop()?.split('?')[0] || fallbackName;
  if (!/\.\w+$/.test(filename)) filename = `${filename}.jpg`;
  const ext = (/\.(\w+)$/.exec(filename)?.[1] || 'jpg').toLowerCase();
  let mimeType = asset.mimeType || `image/${ext === 'jpg' ? 'jpeg' : ext}`;
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';

  if (Platform.OS === 'web') {
    const blob = await (await fetch(asset.uri)).blob();
    form.append(field, blob, filename);
    return;
  }

  form.append(field, { uri: asset.uri, name: filename, type: mimeType } as any);
}

export const measurementsApi = {
  async getMeasurements() {
    return apiClient<MeasurementItem[]>('/measurements', {
      method: 'GET',
    });
  },

  async getMyMeasurements() {
    return apiClient<MeasurementItem[]>('/measurements/my', {
      method: 'GET',
    });
  },

  async getMeasurementById(id: string) {
    return apiClient<MeasurementItem>(`/measurements/${id}`, {
      method: 'GET',
    });
  },

  async createMeasurement(payload: CreateMeasurementPayload) {
    return apiClient<MeasurementItem>('/measurements', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateMeasurement(id: string, payload: Partial<CreateMeasurementPayload>) {
    return apiClient<MeasurementItem>(`/measurements/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteMeasurement(id: string) {
    return apiClient(`/measurements/${id}`, {
      method: 'DELETE',
    });
  },

  /** Predict body measurements from a front + side photo using the BM2-Net model. */
  async predictMeasurements(input: PredictMeasurementsInput) {
    const form = new FormData();
    await appendImage(form, 'front_image', input.frontImage, 'front.jpg');
    await appendImage(form, 'side_image', input.sideImage, 'side.jpg');
    form.append('height', input.height);
    form.append('weight', input.weight);
    form.append('unit', input.unit || 'in');
    form.append('save', input.save ? 'true' : 'false');
    if (input.title) form.append('title', input.title);
    if (input.notes) form.append('notes', input.notes);

    return apiClient<PredictMeasurementsResult>('/measurements/predict', {
      method: 'POST',
      body: form,
      // Model cold-starts can take a while; backend itself waits up to 120s.
      timeoutMs: 150000,
    });
  },
};
