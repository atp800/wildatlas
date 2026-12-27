export type TransferMode = 'bus' | 'van' | 'train' | 'boat' | 'plane' | 'car' | 'scooter';

export interface TransferOption {
  mode: TransferMode;
  label: string;
  // Route note shown beside the label, for example 'via Chumphon' or 'direct'.
  note?: string;
  duration?: string;
  source?: { label: string; url: string; checked: string };
}

// Line icons on a 24 by 24 grid, in the same stroke style as the travel icons.
export const transferIcons: Record<TransferMode, string> = {
  bus: 'M4 15V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9M2 15h20M4 11h16M8 4v7m8-7v7M6 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  van: 'M3 7h11l4 4h3v6h-3M3 7v10h2M9 17h6M14 7v4h7M5 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  train: 'M7 4h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM5 10h14M9 4v6m6-6v6M9 16l-2 4m8-4 2 4M9 13h.01m6 0h.01',
  boat: 'M3 15l2 5h14l2-5ZM5 15V9h14v6M9 9V4h6v5M12 12h.01',
  plane: 'M12 2c.8 0 1.5 1.5 1.5 3.5v3l6.5 4v2l-6.5-2v3.5l2 1.5V21l-3.5-1-3.5 1v-3.5l2-1.5V12.5L4 14.5v-2l6.5-4v-3C10.5 3.5 11.2 2 12 2Z',
  car: 'M2 16v-4c0-.6.4-1 1-1h2l2-5h10l2 5h2c.6 0 1 .4 1 1v4h-2M9 16h6M5 11h14M5 16a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 16a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  scooter: 'M2.5 17a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M16.5 17a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M3 10h6l2 4h3l2-7h3M16.5 7l1.5 10M4 10l1 4.6',
};
