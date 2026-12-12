// Datos de tu proyecto de Supabase.
// La llave publica (anon o publishable) esta en: Supabase > Project Settings > API Keys.
// Es seguro ponerla aqui porque la seguridad la da Row Level Security.
// NUNCA pongas aqui la llave service_role / secret.

export const SUPABASE_URL = 'https://izhhajxjwwznfpnwdtor.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_BN-4wYfE01aatkiHeHxB0Q_aew_Y8Ur';

// Parte de tus ingresos que llega a los sobres, usada para predecir mientras no tengas
// 2 cortes separados por 14 dias o mas. Sale de tu historial: ~$150,000 ahorrados frente a
// $744,153 de ingresos registrados de oct 2024 a nov 2026 (cerca del 20%).
// Si ya tenias ahorro antes de oct 2024, bajala. Tus cortes la reemplazan solos.
export const TASA_AHORRO_INICIAL = 0.2;

// Ingresos fijos que aun no empiezan, para las predicciones
export const INGRESOS_FUTUROS = [
  { nombre: 'Dantukisoft', desde: '2027-02', monto: 2000 },   // empieza el 25 de enero; primer mes completo en febrero
];
