import '../global.css';

import FontAwesome from '@expo/vector-icons/FontAwesome';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
// DEV BYPASS: supabase import kept for AuthForm (unused during bypass).
import { supabase } from '@/lib/supabase';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  initialRouteName: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    ...FontAwesome.font,
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();

  // DEV BYPASS: Auth gate removed temporarily to skip login screen.
  // Restore the original RootLayoutNav body (with checkingAuth / userEmail state)
  // and revert supabase.ts when auth is working again.

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  );
}

function AuthForm(props: {
  busy: boolean;
  error: string | null;
  onClearError: () => void;
  onBusyChange: (v: boolean) => void;
  onEmailChange: (v: string | null) => void;
  onError: (msg: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  async function signIn() {
    props.onClearError();
    props.onBusyChange(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (e) {
      props.onError(e instanceof Error ? e.message : 'Sign in failed.');
    } finally {
      props.onBusyChange(false);
    }
  }

  async function signUp() {
    props.onClearError();
    props.onBusyChange(true);
    try {
      const { error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
    } catch (e) {
      props.onError(e instanceof Error ? e.message : 'Sign up failed.');
    } finally {
      props.onBusyChange(false);
    }
  }

  return (
    <View>
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        style={{
          borderWidth: 1,
          borderColor: '#E5E7EB',
          borderRadius: 12,
          padding: 12,
          marginBottom: 12,
        }}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        secureTextEntry
        style={{
          borderWidth: 1,
          borderColor: '#E5E7EB',
          borderRadius: 12,
          padding: 12,
          marginBottom: 12,
        }}
      />

      {props.error ? (
        <Text style={{ color: '#EF4444', marginBottom: 12 }}>{props.error}</Text>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Pressable
          disabled={props.busy || !email || !password}
          onPress={signIn}
          style={{
            flex: 1,
            backgroundColor: '#007AFF',
            paddingVertical: 12,
            borderRadius: 12,
            opacity: props.busy || !email || !password ? 0.6 : 1,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Login</Text>
        </Pressable>
        <Pressable
          disabled={props.busy || !email || !password}
          onPress={signUp}
          style={{
            flex: 1,
            backgroundColor: '#E5E7EB',
            paddingVertical: 12,
            borderRadius: 12,
            opacity: props.busy || !email || !password ? 0.6 : 1,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontWeight: '700' }}>Sign Up</Text>
        </Pressable>
      </View>
    </View>
  );
}
