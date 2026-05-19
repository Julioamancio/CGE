import { addDays, format, isMonday, isWednesday, parseISO, isAfter, isBefore, startOfDay } from 'date-fns';

export const STAGES = [
  { id: '1', name: '1ª Etapa', start: '2026-02-02', end: '2026-05-18' },
  { id: '2', name: '2ª Etapa', start: '2026-05-19', end: '2026-08-30' },
  { id: '3', name: '3ª Etapa', start: '2026-08-31', end: '2026-12-15' },
];

export function getClassesDatesForStage(stageId: string) {
  const stage = STAGES.find(s => s.id === stageId);
  if (!stage) return [];

  const dates: Date[] = [];
  let current = startOfDay(parseISO(stage.start));
  const end = startOfDay(parseISO(stage.end));

  while (isBefore(current, end) || current.getTime() === end.getTime()) {
    if (isMonday(current) || isWednesday(current)) {
      dates.push(new Date(current));
    }
    current = addDays(current, 1);
  }
  return dates;
}

// Common Brazilian holidays 2026
export const HOLIDAYS = [
  "2026-01-01", // Confraternização Universal
  "2026-02-16", // Carnaval
  "2026-02-17", // Carnaval
  "2026-02-18", // Cinzas
  "2026-04-03", // Sexta-feira Santa
  "2026-04-21", // Tiradentes
  "2026-05-01", // Dia do Trabalho
  "2026-06-04", // Corpus Christi
  "2026-07-09", // Revolução Constitucionalista (SP)
  "2026-08-15", // Assunção de Nossa Senhora
  "2026-09-07", // Independência
  "2026-10-12", // Padroeira do Brasil
  "2026-11-02", // Finados
  "2026-11-15", // Proclamação da República
  "2026-11-20", // Consciência Negra
  "2026-12-25", // Natal
];

export function isHoliday(date: Date, customHolidays: string[] = []) {
  const dateStr = format(date, 'yyyy-MM-dd');
  const isRecess = dateStr >= '2026-07-17' && dateStr <= '2026-07-31';
  return HOLIDAYS.includes(dateStr) || isRecess || customHolidays.includes(dateStr);
}

export function getHolidayReason(date: Date, customHolidays: string[] = []) {
  const dateStr = format(date, 'yyyy-MM-dd');
  if (dateStr >= '2026-07-17' && dateStr <= '2026-07-31') return 'RECESSO';
  if (HOLIDAYS.includes(dateStr)) return 'FERIADO NACIONAL';
  if (customHolidays.includes(dateStr)) return 'FERIADO ESCOLAR';
  return null;
}
