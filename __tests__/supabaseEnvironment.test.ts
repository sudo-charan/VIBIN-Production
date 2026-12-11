import { getSupabaseProjectRef, isApprovedSupabaseTarget } from '@/lib/supabaseEnvironment';

const url = 'https://neuicyvxcsntpiazbjlr.supabase.co';
const ref = 'neuicyvxcsntpiazbjlr';

describe('Supabase project allowlist', () => {
  it('accepts explicitly approved production and development hosts', () => {
    for (const environment of ['production', 'development']) {
      expect(isApprovedSupabaseTarget({ url, environment, approvedProjectRef: ref })).toBe(true);
    }
  });
  it('fails closed when the project ref differs or env is unspecified', () => {
    expect(isApprovedSupabaseTarget({ url, environment: 'production', approvedProjectRef: 'wrong' })).toBe(false);
    expect(isApprovedSupabaseTarget({ url, environment: undefined, approvedProjectRef: ref })).toBe(false);
  });
  it('rejects unexpected hosts, paths and plaintext transport', () => {
    expect(getSupabaseProjectRef('https://neuicyvxcsntpiazbjlr.supabase.co.attacker.invalid')).toBeNull();
    expect(getSupabaseProjectRef('http://neuicyvxcsntpiazbjlr.supabase.co')).toBeNull();
  });
});
