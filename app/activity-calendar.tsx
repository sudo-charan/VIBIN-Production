import { router } from 'expo-router';
import { ArrowLeft, ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { formatSchedule } from '@/constants/dateTime';
import { theme } from '@/constants/theme';

const indiaKey = (iso: string) => {
  const parts = new Intl.DateTimeFormat('en-CA',{ timeZone:'Asia/Kolkata', year:'numeric',month:'2-digit',day:'2-digit' }).formatToParts(new Date(iso));
  const value = Object.fromEntries(parts.map(p => [p.type,p.value]));
  return `${value.year}-${value.month}-${value.day}`;
};
export default function ActivityCalendarScreen() {
  const { activities, memberships, hostedIds, userId } = useAppState();
  const [today] = useState(() => indiaKey(new Date().toISOString()));
  const [month,setMonth] = useState(() => today.slice(0,7));
  const [selected,setSelected] = useState(today);
  const [year,mon] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year,mon,0)).getUTCDate();
  const firstDay = new Date(Date.UTC(year,mon-1,1)).getUTCDay();
  const joined = new Set(memberships.filter(m => m.userId === userId && m.status === 'approved' && !m.leftActivity).map(m => m.activityId));
  const own = activities.filter(a => a.status !== 'cancelled' && (hostedIds.has(a.id) || joined.has(a.id)));
  const dayActivities = own.filter(a => indiaKey(a.startsAt) === selected).sort((a,b) => a.startsAt.localeCompare(b.startsAt));
  const nextMonth = (delta: number) => {
    const next = new Date(Date.UTC(year, mon - 1 + delta,1));
    const m = `${next.getUTCFullYear()}-${String(next.getUTCMonth()+1).padStart(2,'0')}`;
    setMonth(m); setSelected(`${m}-01`);
  };
  const monthLabel = new Intl.DateTimeFormat('en-IN',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(year,mon-1,1)));
  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><ArrowLeft size={20} color={theme.text}/><Text style={styles.backText}>Plans</Text></Pressable>
    <Text style={styles.title}>Activity calendar</Text>
    <Text style={styles.sub}>Your approved and hosted plans, shown in India time.</Text>
    <View style={styles.monthRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => nextMonth(-1)}><ChevronLeft size={25} color={theme.text}/></Pressable>
      <Text style={styles.month}>{monthLabel}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => nextMonth(1)}><ChevronRight size={25} color={theme.text}/></Pressable>
    </View>
    <View style={styles.grid}>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => <Text key={d} style={styles.weekday}>{d}</Text>)}
      {Array.from({length:firstDay},(_,i) => <View key={`empty-${i}`} style={styles.cell}/>)}
      {Array.from({length:daysInMonth},(_,i) => {
        const day = `${month}-${String(i+1).padStart(2,'0')}`;
        const count = own.filter(a => indiaKey(a.startsAt) === day).length;
        return <Pressable key={day} accessibilityRole="button" accessibilityLabel={`${day}, ${count} activities`} accessibilityState={{selected:day===selected}} onPress={() => setSelected(day)} style={[styles.cell,day===selected && styles.selected]}>
          <Text style={[styles.day,day===selected && styles.selectedDay]}>{i+1}</Text>
          {count ? <Text style={styles.count}>{count}</Text> : null}
        </Pressable>;
      })}
    </View>
    <Text style={styles.section}>{selected}</Text>
    {dayActivities.length ? dayActivities.map(a => <Pressable key={a.id} accessibilityRole="button" onPress={() => router.push({pathname:'/activity/[id]',params:{id:a.id}})} style={styles.card}>
      <CalendarDays size={19} color={theme.primaryDark}/><View style={styles.cardBody}><Text style={styles.activityTitle}>{a.title}</Text>
      <Text style={styles.sub}>{formatSchedule(a.startsAt,a.endsAt).startTime} · {a.location} · {hostedIds.has(a.id)?'Hosting':'Joined'}</Text></View>
    </Pressable>) : <Text style={styles.sub}>No activities on this date.</Text>}
  </ScrollView></SafeAreaView>;
}
const styles=StyleSheet.create({
 safe:{flex:1,backgroundColor:theme.background},content:{padding:20,gap:13,paddingBottom:70},
 back:{flexDirection:'row',alignItems:'center',gap:8,minHeight:44},backText:{color:theme.text,fontWeight:'800'},
 title:{fontSize:30,fontWeight:'900',color:theme.text},sub:{color:theme.secondaryText,fontSize:13,lineHeight:21},
 monthRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingVertical:10},
 month:{color:theme.text,fontSize:19,fontWeight:'900'},
 grid:{flexDirection:'row',flexWrap:'wrap',backgroundColor:theme.surface,borderRadius:14,padding:6},
 weekday:{width:'14.2857%',textAlign:'center',fontWeight:'800',color:theme.secondaryText,fontSize:11,paddingVertical:12},
 cell:{width:'14.2857%',height:54,alignItems:'center',justifyContent:'center',borderRadius:10},
 selected:{backgroundColor:theme.primary},day:{color:theme.text,fontWeight:'700'},selectedDay:{fontWeight:'900'},
 count:{fontSize:10,fontWeight:'900',color:theme.primaryDark},
 section:{fontSize:19,fontWeight:'900',color:theme.text,marginTop:14},
 card:{flexDirection:'row',gap:12,padding:14,borderRadius:14,backgroundColor:theme.surface,alignItems:'center'},
 cardBody:{flex:1,gap:5},activityTitle:{fontWeight:'900',fontSize:15,color:theme.text}
});