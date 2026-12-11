import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Megaphone, Vote } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { theme } from '@/constants/theme';
import { createPoll, getActivitySocial, publishAnnouncement, votePoll, type ActivitySocial } from '@/lib/services/socialFeatures';

export default function ActivitySocialScreen() {
  const { activityId = '' } = useLocalSearchParams<{ activityId: string }>();
  const { activities, hostedIds } = useAppState();
  const activity = activities.find(item => item.id === activityId);
  const hosting = hostedIds.has(activityId);
  const [social, setSocial] = useState<ActivitySocial>({ polls: [], announcements: [] });
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!activityId) return;
    try { setSocial(await getActivitySocial(activityId)); setError(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load polls and updates.'); }
    finally { setLoading(false); }
  }, [activityId]);
  useEffect(() => { const task = setTimeout(() => { void reload(); }, 0); return () => clearTimeout(task); }, [reload]);
  const submit = async (kind: 'poll' | 'notice', pollId?: string, choice?: number) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (kind === 'notice') {
        await publishAnnouncement(activityId, notice.trim());
        setNotice('');
      } else if (pollId && choice !== undefined) {
        await votePoll(pollId, choice);
      } else {
        await createPoll(activityId, question.trim(), options.map(x => x.trim()));
        setQuestion(''); setOptions(['', '']);
      }
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save. Please retry.');
    } finally { setBusy(false); }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <ArrowLeft size={20} color={theme.text}/><Text style={styles.backText}>Back to group</Text>
        </Pressable>
        <Text style={styles.title}>Group updates</Text>
        <Text style={styles.sub}>{activity?.title ?? 'Activity'} · Only the host and approved members can view these updates.</Text>
        <Pressable accessibilityRole="button" onPress={() => void reload()} style={styles.smallButton}><Text style={styles.actionText}>Refresh updates</Text></Pressable>
        {loading ? <ActivityIndicator color={theme.primaryDark}/> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <View style={styles.section}>
          <View style={styles.heading}><Megaphone size={18} color={theme.primaryDark}/><Text style={styles.headingText}>Host announcements</Text></View>
          {hosting ? <>
            <TextInput accessibilityLabel="Announcement to approved activity members" multiline value={notice} maxLength={1000} onChangeText={setNotice} placeholder="Tell your group about a change or update…" placeholderTextColor={theme.secondaryText} style={styles.input}/>
            <Pressable disabled={busy || notice.trim().length < 3} accessibilityRole="button" onPress={() => void submit('notice')} style={styles.action}><Text style={styles.actionText}>Post announcement</Text></Pressable>
          </> : null}
          {social.announcements.map(item => <View key={item.id} style={styles.card}><Text style={styles.message}>{item.body}</Text><Text style={styles.date}>{new Date(item.createdAt).toLocaleString('en-IN')}</Text></View>)}
          {!social.announcements.length ? <Text style={styles.sub}>No host announcements yet.</Text> : null}
        </View>
        <View style={styles.section}>
          <View style={styles.heading}><Vote size={18} color={theme.primaryDark}/><Text style={styles.headingText}>Group polls</Text></View>
          {hosting ? <View style={styles.card}>
            <TextInput accessibilityLabel="New poll question" value={question} maxLength={180} onChangeText={setQuestion} placeholder="What should the group decide?" placeholderTextColor={theme.secondaryText} style={styles.input}/>
            {options.map((option,index) => <TextInput key={index} accessibilityLabel={`Option ${index+1}`} value={option} maxLength={80} onChangeText={value => setOptions(current => current.map((s,i) => i === index ? value : s))} placeholder={`Option ${index+1}`} placeholderTextColor={theme.secondaryText} style={styles.input}/>)}
            <View style={styles.optionsRow}>
              {options.length < 5 ? <Pressable accessibilityRole="button" onPress={() => setOptions(old => [...old,''])}><Text style={styles.actionText}>+ Add option</Text></Pressable> : null}
              {options.length > 2 ? <Pressable accessibilityRole="button" onPress={() => setOptions(old => old.slice(0,-1))}><Text style={styles.actionText}>Remove last</Text></Pressable> : null}
            </View>
            <Pressable accessibilityRole="button" disabled={busy || question.trim().length < 3 || options.some(x => !x.trim())} onPress={() => void submit('poll')} style={styles.action}><Text style={styles.actionText}>Create poll</Text></Pressable>
          </View> : null}
          {social.polls.map(poll => <View key={poll.id} style={styles.card}>
            <Text style={styles.pollQuestion}>{poll.question}</Text>
            {poll.options.map((label,index) => <Pressable
              key={index} accessibilityRole="button" accessibilityState={{ selected: poll.myChoice === index }}
              disabled={busy} onPress={() => void submit('poll',poll.id,index)} style={[styles.choice,poll.myChoice === index && styles.selected]}>
              <Text style={styles.message}>{label}{poll.myChoice === index ? ' ✓' : ''}</Text>
              <Text style={styles.date}>{poll.counts[index] ?? 0} votes</Text>
            </Pressable>)}
          </View>)}
          {!social.polls.length ? <Text style={styles.sub}>No polls yet. The host can create one.</Text> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles=StyleSheet.create({
  safe:{flex:1,backgroundColor:theme.background},content:{padding:20,paddingBottom:80,gap:14},
  back:{flexDirection:'row',gap:8,alignItems:'center',minHeight:44},backText:{fontWeight:'800',color:theme.text},
  title:{fontSize:30,fontWeight:'900',color:theme.text},sub:{fontSize:13,color:theme.secondaryText,lineHeight:21},
  section:{gap:12,marginTop:16},heading:{flexDirection:'row',gap:9,alignItems:'center'},headingText:{fontSize:20,fontWeight:'900',color:theme.text},
  input:{backgroundColor:theme.surface,borderRadius:12,padding:13,color:theme.text,minHeight:48},
  card:{backgroundColor:theme.surface,padding:14,borderRadius:15,gap:9},
  message:{color:theme.text,fontSize:14,lineHeight:21},pollQuestion:{fontSize:17,color:theme.text,fontWeight:'900'},
  date:{fontSize:12,color:theme.secondaryText},choice:{padding:11,borderRadius:12,backgroundColor:theme.muted,flexDirection:'row',justifyContent:'space-between',gap:9},
  selected:{backgroundColor:theme.primary},optionsRow:{flexDirection:'row',gap:20,padding:8},
  smallButton:{alignSelf:'flex-start',padding:10,backgroundColor:theme.muted,borderRadius:12},
  action:{padding:13,backgroundColor:theme.primary,borderRadius:12,alignItems:'center',opacity:1},
  actionText:{color:theme.primaryDark,fontWeight:'900'},error:{color:theme.danger,fontSize:13}
});
