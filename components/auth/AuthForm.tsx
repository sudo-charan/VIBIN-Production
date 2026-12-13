import { githubAvailable, signInWithGithub } from '@/lib/services/githubAuth';
import { router } from 'expo-router';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '@/components/auth/AuthButton';
import { AuthShell } from '@/components/auth/AuthShell';
import { AuthTextField, type TextInputInstance } from '@/components/auth/AuthTextField';
import { PasswordStrength } from '@/components/auth/PasswordStrength';
import { useAuthState } from '@/components/AuthState';
import { theme } from '@/constants/theme';
import { createAttemptLimiter } from '@/lib/attemptLimiter';
import { formatAuthError, normalizeEmail, validateEmail, validateNewPassword } from '@/lib/authValidation';

type Mode = 'sign-in' | 'sign-up';
type FieldErrors = { email?: string; password?: string; confirm?: string; };

const copy = {
  'sign-in': { title: 'Welcome back', subtitle: 'Log in to see what is happening near you.', submit: 'Log in' },
  'sign-up': {
    title: 'Create your account',
    subtitle: 'Join in a minute and start making plans with people nearby.',
    submit: 'Create account',
  },
} as const;

export function AuthForm({ mode }: { mode: Mode; }) {
  const { configured, signIn, signUp } = useAuthState();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [github, setGithub] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [limiter] = useState(() => createAttemptLimiter());
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);
  const signUpMode = mode === 'sign-up';

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = setTimeout(() => setLockSeconds(Math.ceil(limiter.remainingLockMs() / 1000)), 1000);
    return () => clearTimeout(timer);
  }, [lockSeconds, limiter]);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    const emailError = validateEmail(email);
    if (emailError) next.email = emailError;
    if (signUpMode) {
      const passwordError = validateNewPassword(password);
      if (passwordError) next.password = passwordError;
      if (!confirm) next.confirm = 'Repeat your password.';
      else if (confirm !== password) next.confirm = 'Passwords do not match.';
    } else if (!password) {
      next.password = 'Enter your password.';
    }
    return next;
  };

  const submit = async () => {
    if (busy) return;
    setFormError(null);
    const lockMs = limiter.remainingLockMs();
    if (!signUpMode && lockMs > 0) {
      setLockSeconds(Math.ceil(lockMs / 1000));
      return;
    }
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      if (signUpMode) {
        const signedIn = await signUp(email, password);
        // With email confirmation on there is no session yet; the root layout opens the app once there is one.
        if (!signedIn) router.replace({ pathname: '/email-confirmation', params: { email: normalizeEmail(email) } });
      } else {
        await signIn(email, password);
        limiter.reset();
      }
    } catch (caught) {
      if (!signUpMode) {
        limiter.recordFailure();
        setLockSeconds(Math.ceil(limiter.remainingLockMs() / 1000));
      }
      setFormError(formatAuthError(caught));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (configured) void githubAvailable().then(enabled => { if (active) setGithub(enabled); });
    return () => { active = false; };
  }, [configured]);

  const githubLogin = async () => {
    if (busy) return;
    setBusy(true);
    setFormError(null);
    try {
      setFormError(await signInWithGithub());
    } finally {
      setBusy(false);
    }
  };

  const locked = lockSeconds > 0;
  const switchTo = (next: Mode) => {
    if (next !== mode && !busy) router.replace(next === 'sign-in' ? '/sign-in' : '/sign-up');
  };

  return (
    <AuthShell>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {(['sign-in', 'sign-up'] as const).map((tab) => (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === mode }}
            onPress={() => switchTo(tab)}
            style={[styles.tab, tab === mode && styles.tabActive]}
          >
            <Text style={[styles.tabText, tab === mode && styles.tabTextActive]}>
              {tab === 'sign-in' ? 'Log in' : 'Sign up'}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.title}>{copy[mode].title}</Text>
      <Text style={styles.subtitle}>{copy[mode].subtitle}</Text>

      {!configured ? (
        <View accessibilityRole="alert" style={styles.notice}>
          <Text style={styles.noticeTitle}>Server connection missing</Text>
          <Text style={styles.noticeText}>
            Copy .env.example to .env, add your Supabase URL and publishable key, then restart Expo.
          </Text>
        </View>
      ) : null}

      {github && (
        <AuthButton label="Continue with GitHub" variant="ghost" disabled={busy || locked} onPress={() => void githubLogin()} />
      )}
      <View style={styles.form}>
        <AuthTextField
          label="Email"
          icon={<Mail size={18} color={theme.secondaryText} />}
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            if (errors.email) setErrors((current) => ({ ...current, email: undefined }));
          }}
          error={errors.email}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          keyboardType="email-address"
          returnKeyType="next"
          maxLength={254}
          editable={!busy}
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <AuthTextField
          ref={passwordRef}
          label="Password"
          icon={<Lock size={18} color={theme.secondaryText} />}
          trailing={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              hitSlop={10}
              onPress={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? (
                <EyeOff size={20} color={theme.secondaryText} />
              ) : (
                <Eye size={20} color={theme.secondaryText} />
              )}
            </Pressable>
          }
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            if (errors.password) setErrors((current) => ({ ...current, password: undefined }));
          }}
          error={errors.password}
          placeholder={signUpMode ? 'Create a password' : 'Your password'}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={signUpMode ? 'new-password' : 'current-password'}
          textContentType={signUpMode ? 'newPassword' : 'password'}
          returnKeyType={signUpMode ? 'next' : 'go'}
          maxLength={128}
          editable={!busy}
          onSubmitEditing={() => (signUpMode ? confirmRef.current?.focus() : void submit())}
        />
        {signUpMode ? <PasswordStrength password={password} /> : null}
        {signUpMode ? (
          <AuthTextField
            ref={confirmRef}
            label="Confirm password"
            icon={<Lock size={18} color={theme.secondaryText} />}
            value={confirm}
            onChangeText={(value) => {
              setConfirm(value);
              if (errors.confirm) setErrors((current) => ({ ...current, confirm: undefined }));
            }}
            error={errors.confirm}
            placeholder="Repeat your password"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            maxLength={128}
            editable={!busy}
            onSubmitEditing={() => void submit()}
          />
        ) : (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/forgot-password')}
            hitSlop={8}
            style={styles.forgot}
          >
            <Text style={styles.link}>Forgot password?</Text>
          </Pressable>
        )}
      </View>

      {formError ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.formError}>
          {formError}
        </Text>
      ) : null}
      {locked ? (
        <Text accessibilityLiveRegion="polite" style={styles.formError}>
          Too many failed attempts. Try again in {lockSeconds}s.
        </Text>
      ) : null}

      <View style={styles.submit}>
        <AuthButton
          label={locked ? `Try again in ${lockSeconds}s` : copy[mode].submit}
          busy={busy}
          disabled={locked}
          onPress={() => void submit()}
        />
      </View>

      {signUpMode ? (
        <Text style={styles.legal}>
          VIBIN is for adults aged 18 and over; you will confirm your age next. By continuing you agree to the{' '}
          <Text accessibilityRole="link" style={styles.legalLink} onPress={() => router.push('/legal')}>
            Terms and Privacy information
          </Text>
          .
        </Text>
      ) : null}
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: theme.muted, borderRadius: 16, padding: 4, marginTop: 26 },
  tab: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: theme.surface },
  tabText: { color: theme.secondaryText, fontWeight: '800', fontSize: 14 },
  tabTextActive: { color: theme.primaryDark },
  title: { color: theme.text, fontSize: 30, fontWeight: '900', letterSpacing: -0.6, marginTop: 24 },
  subtitle: { color: theme.secondaryText, fontSize: 15, lineHeight: 22, marginTop: 4, marginBottom: 14 },
  notice: { borderRadius: 14, backgroundColor: theme.muted, padding: 14, marginBottom: 8 },
  noticeTitle: { color: theme.text, fontWeight: '900' },
  noticeText: { color: theme.secondaryText, marginTop: 4, lineHeight: 19 },
  form: { gap: 14 },
  forgot: { alignSelf: 'flex-end', minHeight: 32, justifyContent: 'center' },
  link: { color: theme.primaryDark, fontWeight: '800' },
  formError: { color: theme.danger, lineHeight: 20, marginTop: 12 },
  submit: { marginTop: 20 },
  legal: { color: theme.secondaryText, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 16 },
  legalLink: { color: theme.primaryDark, fontWeight: '800', textDecorationLine: 'underline' },
});
