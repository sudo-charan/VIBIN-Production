import { planActivityReminders } from '@/lib/services/reminderPlanner';
import type { Activity } from '@/types/activity';

const NOW = Date.UTC(2026,11,11,12,0);
const plan = (id: string, start: number, status: Activity['status']='published') => ({
  id, title:'Badminton', location:'Mangaluru', startsAt:new Date(start).toISOString(),
  status
}) as Activity;

describe('smart activity reminder planner', () => {
  it('schedules 24h, 2h and 30m for a joined published activity', () => {
    const result = planActivityReminders([plan('yes',NOW+48*3600000)],new Set(['yes']),NOW);
    expect(result.map(r => r.label)).toEqual(['tomorrow','in two hours','in 30 minutes']);
    expect(new Set(result.map(r => r.reminderKey)).size).toBe(3);
  });
  it('never schedules cancelled, unrelated or already-started activities', () => {
    const result = planActivityReminders([
      plan('not-member',NOW+48*3600000),
      plan('cancelled',NOW+48*3600000,'cancelled'),
      plan('past',NOW-1000),
    ],new Set(['cancelled','past']),NOW);
    expect(result).toEqual([]);
  });
  it('caps scheduled events at 54 for phone compatibility', () => {
    const activities = Array.from({length:30},(_,i)=>plan('id-'+i,NOW+(i+2)*86400000));
    const result=planActivityReminders(activities,new Set(activities.map(a=>a.id)),NOW);
    expect(result).toHaveLength(54);
  });
  it('rescheduling changes stable reminder keys and too-soon offsets are skipped', () => {
    const old=planActivityReminders([plan('a',NOW+3600000)],new Set(['a']),NOW);
    const newTime=planActivityReminders([plan('a',NOW+5400000)],new Set(['a']),NOW);
    expect(old).toHaveLength(1);
    expect(old[0].reminderKey).not.toBe(newTime[0].reminderKey);
  });
});
