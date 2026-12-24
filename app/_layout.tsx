import { DefaultTheme, Stack, ThemeProvider, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { Platform, StyleSheet, View } from 'react-native';
import 'react-native-reanimated';
import { AnimatedSplash } from '@/components/AnimatedSplash';
import { AppStateProvider } from '@/components/AppState';
import { AuthStateProvider, useAuthState } from '@/components/AuthState';
import { theme } from '@/constants/theme';

export { RecoveryScreen as ErrorBoundary } from '@/components/RecoveryScreen';

export const unstable_settings = { initialRouteName: 'welcome' };

// Keep the native splash up until the animated splash has drawn its first frame.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const navigationTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: theme.background, primary: theme.primaryDark },
};

export default function RootLayout() {
  return (
    <AuthStateProvider>
      <ThemeProvider value={navigationTheme}>
        <AuthenticatedState />
      </ThemeProvider>
    </AuthStateProvider>
  );
}

function AuthenticatedState() {
  const { session, eligible, loading, error } = useAuthState();
  const [splashVisible, setSplashVisible] = useState(true);
  useEffect(() => {
    if (Platform.OS === 'web' || loading || !session || !eligible || error) return;
    const sub = Notifications.addNotificationResponseReceivedListener(response => {
      const id = response.notification.request.content.data?.activityId;
      if (typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)) {
        router.push({pathname:'/activity/[id]',params:{id}});
      }
    });
    return () => sub.remove();
  }, [session, eligible, loading, error]);
  const hideNativeSplash = useCallback(() => {
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  const finishSplash = useCallback(() => setSplashVisible(false), []);

  const content = session && eligible && !error ? (
    <AppStateProvider key={session.user.id} userId={session.user.id}>
      <RootStack />
    </AppStateProvider>
  ) : (
    <RootStack />
  );

  return (
    <View style={styles.root}>
      {loading ? null : content}
      {splashVisible ? <AnimatedSplash ready={!loading} onShown={hideNativeSplash} onFinished={finishSplash} /> : null}
    </View>
  );
}

function RootStack() {
  const { session, eligible, error } = useAuthState();

  return (
    <Stack>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="sign-up" options={{ headerShown: false }} />
        <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
        <Stack.Screen name="email-confirmation" options={{ headerShown: false }} />
        <Stack.Screen name="legal" options={{ title: 'VIBIN information' }} />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(session) && Boolean(error)}>
        <Stack.Screen name="account-status" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(session) && !error && !eligible}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(session) && !error && eligible}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="activity/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ headerShown: false }} />
        <Stack.Screen name="explore-map" options={{ headerShown: false }} />
        <Stack.Screen name="saved-activities" options={{ headerShown: false }} />
        <Stack.Screen name="activity-calendar" options={{ headerShown: false }} />
        <Stack.Screen name="activity-social" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
        <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="participants/[activityId]" options={{ title: 'Participants' }} />
        <Stack.Screen name="member/[id]" options={{ title: 'Profile' }} />
        <Stack.Screen name="report" options={{ title: 'Report' }} />
        <Stack.Screen name="blocked-users" options={{ title: 'Blocked users' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="settings/[page]" options={{ title: 'VIBIN information' }} />
        <Stack.Screen name="profile/edit" options={{ title: 'Edit profile' }} />
        <Stack.Screen name="profile/interests" options={{ title: 'Interests' }} />
      </Stack.Protected>
      <Stack.Screen name="password-recovery" options={{ headerShown: false }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.background },
});

