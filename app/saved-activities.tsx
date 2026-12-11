import { router } from 'expo-router';
import { Bookmark, ArrowLeft } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { ActivityCard } from '@/components/explore/ActivityCards';
import { loadSavedIds, setSavedActivity } from '@/lib/services/socialFeatures';
import { theme } from '@/constants/theme';

export default function SavedActivitiesScreen() {
  const { activities, hostedIds, joinedIds, membershipFor, toggleJoin } = useAppState();
  const [ids, setIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try { setIds(await loadSavedIds()); setError(null); }
    catch { setError('Could not load saved activities. Check your connection and retry.'); }
  }, []);
  useEffect(() => { const task = setTimeout(() => { void refresh(); }, 0); return () => clearTimeout(task); }, [refresh]);
  const remove = async (id: string) => {
    try { await setSavedActivity(id, false); setIds(previous => previous.filter(x => x !== id)); }
    catch { setError('Could not remove bookmark. Try again.'); }
  };
  const saved = activities.filter(a => ids.includes(a.id) && a.status === 'published');
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <ArrowLeft size={20} color={theme.text} /><Text style={styles.backLabel}>Explore</Text>
        </Pressable>
        <Text style={styles.title}>Saved activities</Text>
        <Text style={styles.description}>Only you can see your bookmarks. Save an upcoming activity to find it here later.</Text>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.refresh}><Text style={styles.refreshText}>Refresh saved</Text></Pressable>
        {saved.length ? saved.map(item => {
          const member = membershipFor(item.id);
          return <ActivityCard key={item.id} activity={item}
            joined={joinedIds.has(item.id) || member?.status === 'pending'}
            pending={member?.status === 'pending'}
            hosting={hostedIds.has(item.id)}
            onJoin={() => void toggleJoin(item.id)}
            saved onSave={() => void remove(item.id)} />;
        }) : <View style={styles.empty}><Bookmark size={30} color={theme.primaryDark}/><Text style={styles.description}>No saved upcoming activities in your loaded feed yet.</Text></View>}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles=StyleSheet.create({
  safe:{flex:1,backgroundColor:theme.background},content:{padding:20,paddingBottom:60},
  back:{flexDirection:'row',gap:8,alignItems:'center',minHeight:45},backLabel:{color:theme.text,fontWeight:'700'},
  title:{color:theme.text,fontSize:30,fontWeight:'900',marginTop:10},
  description:{color:theme.secondaryText,lineHeight:22,marginTop:10},
  error:{color:theme.danger,marginTop:12},
  refresh:{alignSelf:'flex-start',marginVertical:14,padding:10,backgroundColor:theme.primary,borderRadius:12},
  refreshText:{color:theme.primaryDark,fontWeight:'800'},
  empty:{alignItems:'center',paddingVertical:55,gap:12}
});
