import { router } from 'expo-router';
import { useState } from 'react';
import { MapPin, ArrowLeft, ExternalLink } from 'lucide-react-native';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View, Alert } from 'react-native';
import { WebView } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { theme } from '@/constants/theme';
import { isBrowsable } from '@/lib/exploreFilters';

/** Map locations deliberately use public locality text, never private exact venues. */
export default function ExploreMapScreen() {
  const { activities, profile } = useAppState();
  const [viewedAt] = useState(() => Date.now());
  const locations = [...new Map(
    activities.filter(a => isBrowsable(a, viewedAt) && Boolean(a.location.trim()))
      .map(a => [a.location.trim().toLowerCase(), a.location.trim()])
  ).values()];
  const [selected,setSelected] = useState<string | null>(null);
  const area = selected && locations.includes(selected) ? selected : locations[0] ?? null;
  const query = [area, profile.city, 'India'].filter(Boolean).join(', ');
  const mapUrl = 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(query);
  const openExternal = async () => {
    if (!area) return;
    try { await Linking.openURL(mapUrl); }
    catch { Alert.alert('Map unavailable', 'Please try again when your connection is restored.'); }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <ArrowLeft color={theme.text} size={20}/><Text style={styles.backText}>Explore</Text>
        </Pressable>
        <Text style={styles.title}>Nearby activity areas</Text>
        <Text style={styles.subtitle}>Select an activity locality to explore its approximate area on OpenStreetMap. This is an interactive area map, not individual event pins.</Text>
        <View style={styles.safety}><MapPin color={theme.primaryDark} size={18}/>
          <Text style={styles.safetyText}>Exact meeting venues are never used in map searches. The map uses public area names only.</Text>
        </View>
        {locations.length === 0 ? <Text style={styles.muted}>No upcoming activity areas yet.</Text> :
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.areas}>
              {locations.map(location => {
                const count = activities.filter(a => isBrowsable(a,viewedAt) && a.location.toLowerCase() === location.toLowerCase()).length;
                return <Pressable key={location} accessibilityRole="button" accessibilityState={{selected:area===location}} accessibilityLabel={'Show '+location+' on map'} onPress={() => setSelected(location)} style={[styles.areaChip,area===location && styles.selectedChip]}>
                  <Text style={styles.area}>{location} · {count}</Text>
                </Pressable>;
              })}
            </ScrollView>
            <View style={styles.map}>
              {Platform.OS === 'web' ? <View style={styles.fallback}><Text style={styles.muted}>Open the interactive area map in your browser.</Text></View> :
                <WebView key={mapUrl} source={{uri:mapUrl}} style={styles.webview}
                  javaScriptEnabled
                  originWhitelist={['https://*']}
                  onShouldStartLoadWithRequest={request => {
                    try { const url = new URL(request.url); return url.protocol === 'https:' && (url.hostname === 'openstreetmap.org' || url.hostname.endsWith('.openstreetmap.org')); }
                    catch { return false; }
                  }}
                  startInLoadingState
                  renderError={() => <View style={styles.fallback}><Text style={styles.muted}>Map unavailable. Try your browser or reconnect.</Text></View>}
                />}
            </View>
            <Pressable accessibilityRole="button" onPress={() => void openExternal()} style={styles.external}>
              <ExternalLink color={theme.primaryDark} size={18}/><Text style={styles.link}>Open full map in browser</Text>
            </Pressable>
          </>}
        <Text style={styles.note}>Approximate map results are supplied by OpenStreetMap. Exact pins and distance calculations would require separately approved geocoded coarse coordinates.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles=StyleSheet.create({
 safe:{flex:1,backgroundColor:theme.background},content:{padding:20,gap:14,paddingBottom:50},
 back:{flexDirection:'row',alignItems:'center',gap:7,minHeight:44},backText:{fontWeight:'800',color:theme.text},
 title:{fontSize:30,fontWeight:'900',color:theme.text},subtitle:{color:theme.secondaryText,fontSize:14,lineHeight:22},
 safety:{padding:15,borderRadius:16,backgroundColor:theme.primary,flexDirection:'row',gap:10,alignItems:'center'},safetyText:{flex:1,fontSize:12,fontWeight:'700',color:theme.text,lineHeight:18},
 areas:{gap:9,paddingVertical:8},areaChip:{padding:12,backgroundColor:theme.surface,borderRadius:12},selectedChip:{backgroundColor:theme.primary},
 area:{color:theme.text,fontWeight:'800'},map:{height:410,borderRadius:16,overflow:'hidden',backgroundColor:theme.surface},
 webview:{flex:1},fallback:{flex:1,alignItems:'center',justifyContent:'center',padding:14},
 external:{flexDirection:'row',alignItems:'center',gap:9,padding:13,backgroundColor:theme.surface,borderRadius:12},
 link:{color:theme.primaryDark,fontWeight:'800'},note:{fontSize:12,lineHeight:18,color:theme.secondaryText,marginTop:6},muted:{color:theme.secondaryText}
});
