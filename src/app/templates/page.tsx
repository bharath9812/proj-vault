import React from 'react';
import { TemplatesClient } from '@/components/templates/TemplatesClient';

export const metadata = {
  title: 'Engineering Templates & Reference Architectures | Velocis EKMS',
  description: 'Standardized engineering templates, BOQ sheets, and schematic baselines.',
};

export default function TemplatesPage() {
  return <TemplatesClient />;
}
