import { apiRequest } from "./client";

// Health pillar (D15, D17): a personal log, not connected to any provider.

type Sourced = { provider: string; externalId: string | null };

export type Dose = { id: string; date: string; takenAt: string; status: "TAKEN" | "SKIPPED"; note: string | null };

export type Medication = Sourced & {
  id: string;
  name: string;
  dosage: string | null;
  instructions: string | null;
  timesPerDay: number;
  startDate: string;
  endDate: string | null;
  prescriber: string | null;
  today: { due: number; taken: number; doses: Dose[] };
  adherence7d: { due: number; taken: number; ratio: number | null };
};

export type MedicationInput = { name: string; dosage?: string; instructions?: string; timesPerDay: number; startDate?: string; endDate?: string; prescriber?: string };

export type Symptom = { id: string; date: string; name: string; severity: number; notes: string | null };

export type VitalType = "BLOOD_PRESSURE" | "HEART_RATE" | "BLOOD_GLUCOSE" | "TEMPERATURE" | "OXYGEN_SATURATION" | "RESPIRATORY_RATE";
export type Vital = Sourced & { id: string; type: VitalType; value: number; value2: number | null; unit: string; measuredAt: string; notes: string | null };

export type AppointmentStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED";
export type Appointment = Sourced & {
  id: string;
  title: string;
  providerName: string | null;
  location: string | null;
  startsAt: string;
  status: AppointmentStatus;
  notes: string | null;
};

export type DocumentType = "LAB_RESULT" | "PRESCRIPTION" | "REPORT" | "IMAGING" | "VACCINATION" | "INSURANCE" | "OTHER";
export type HealthDocument = Sourced & { id: string; title: string; type: DocumentType; date: string; issuer: string | null; url: string | null; notes: string | null };

export type HealthSummary = {
  medsToday: { due: number; taken: number; active: number };
  nextAppointment: Appointment | null;
  latestVitals: Vital[];
  symptoms7d: { entries: number; top: { name: string; entries: number }[] };
};

/** Mirrors the API's allowed units (first one is the default). */
export const VITALS: Record<VitalType, { label: string; units: string[]; pair?: boolean }> = {
  BLOOD_PRESSURE: { label: "Blood pressure", units: ["mmHg"], pair: true },
  HEART_RATE: { label: "Heart rate", units: ["bpm"] },
  BLOOD_GLUCOSE: { label: "Blood glucose", units: ["mmol/L", "mg/dL"] },
  TEMPERATURE: { label: "Temperature", units: ["°C", "°F"] },
  OXYGEN_SATURATION: { label: "Oxygen saturation", units: ["%"] },
  RESPIRATORY_RATE: { label: "Breathing rate", units: ["breaths/min"] },
};

export const DOCUMENT_TYPE_LABEL: Record<DocumentType, string> = {
  LAB_RESULT: "Lab result",
  PRESCRIPTION: "Prescription",
  REPORT: "Report / letter",
  IMAGING: "Scan / imaging",
  VACCINATION: "Vaccination",
  INSURANCE: "Insurance",
  OTHER: "Other",
};

export const formatVital = (v: Pick<Vital, "value" | "value2" | "unit">) => `${v.value}${v.value2 != null ? `/${v.value2}` : ""} ${v.unit}`;

function crud<T, Input>(path: string) {
  return {
    list: (token: string, query = "") => apiRequest<T[]>(`${path}${query}`, { token }),
    create: (token: string, body: Input) => apiRequest<T>(path, { method: "POST", token, body }),
    update: (token: string, id: string, body: Partial<Input> & Record<string, unknown>) => apiRequest<T>(`${path}/${id}`, { method: "PATCH", token, body }),
    remove: (token: string, id: string) => apiRequest<{ id: string }>(`${path}/${id}`, { method: "DELETE", token }),
  };
}

export const healthApi = {
  summary: (token: string) => apiRequest<HealthSummary>("/health/summary", { token }),
  medications: {
    ...crud<Medication, MedicationInput>("/health/medications"),
    logDose: (token: string, id: string, body: { status?: "TAKEN" | "SKIPPED"; date?: string } = {}) =>
      apiRequest<Dose>(`/health/medications/${id}/doses`, { method: "POST", token, body }),
    removeDose: (token: string, doseId: string) => apiRequest<{ id: string }>(`/health/doses/${doseId}`, { method: "DELETE", token }),
  },
  symptoms: crud<Symptom, { date: string; name: string; severity: number; notes?: string }>("/health/symptoms"),
  vitals: crud<Vital, { type: VitalType; value: number; value2?: number; unit: string; measuredAt?: string; notes?: string }>("/health/vitals"),
  appointments: crud<Appointment, { title: string; providerName?: string; location?: string; startsAt: string; notes?: string }>("/health/appointments"),
  documents: crud<HealthDocument, { title: string; type: DocumentType; date: string; issuer?: string; url?: string; notes?: string }>("/health/documents"),
};
