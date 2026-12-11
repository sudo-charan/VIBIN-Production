import { router } from 'expo-router';
import { useState } from 'react';
import { MapPin, ArrowLeft, ExternalLink } from 'lucide-react-native';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppState } from '@/components/AppState';
import { theme } from '@/constants/theme';
import { isBrowsable } from '@/lib/exploreFilters';

/** We only have public locality strings, not verified coordinates. Never fabricate map pins. */
export default function ExploreMapScreen() {
  const { activities, profile } = useAppState();
  const [viewedAt] = useState(() => Date.now());
  const locations = [...new Set(activities.filter((a) => isBrowsable(a, viewedAt)).map((a) => a.location.trim()).filter(Boolean))];
  const openArea = async (area: string) => {
    const query = [area, profile.city, 'India'].filter(Boolean).join(', ');
    const url = `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}`;
    try { await Linking.openURL(url); } catch { Alert.alert('Map unavailable', 'Please try again when your connection is restored.'); }
  };
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}><ArrowLeft color={theme.text} size={20} /><Text style={styles.backText}>Explore</Text></Pressable>
        <Text style={styles.title}>Explore places</Text>
        <Text style={styles.subtitle}>Browse the public areas where upcoming activities are happening. Open an area in OpenStreetMap to explore it.</Text>
        <View style={styles.safety}><MapPin color={theme.primaryDark} size={18} /><Text style={styles.safetyText}>Only approximate locations are shown. Exact meeting venues stay private until authorized.</Text></View>
        {locations.length === 0 ? <Text style={styles.muted}>No upcoming activity areas yet.</Text> : locations.map((location) => (
          <Pressable key={location} accessibilityRole="link" accessibilityLabel={`Open map for ${location}`} onPress={() => void openArea(location)} style={styles.card}>
            <MapPin color={theme.primaryDark} size={20} />
            <Text style={styles.area} numberOfLines={2}>{location}</Text>
            <ExternalLink color={theme.secondaryText} size={17} />
          </Pressable>
        ))}
        <Text style={styles.note}>Full interactive map pins and distance filtering require geocoded approximate coordinates, which the existing database does not store.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
 safe:{flex:1,backgroundColor:theme.background},content:{padding:22,gap:14},back:{flexDirection:'row',alignItems:'center',gap:7,minHeight:44},backText:{fontWeight:'800',color:theme.text},
 title:{fontSize:32,fontWeight:'900',color:theme.text},subtitle:{color:theme.secondaryText,fontSize:14,lineHeight:22},safety:{padding:15,borderRadius:16,backgroundColor:theme.primary,flexDirection:'row',gap:10,alignItems:'center'},safetyText:{flex:1,fontSize:12,fontWeight:'700',color:theme.text,lineHeight:18},
 card:{minHeight:70,backgroundColor:theme.surface,padding:16,borderRadius:16,flexDirection:'row',alignItems:'center',gap:12},area:{flex:1,color:theme.text,fontWeight:'800'},note:{fontSize:12,lineHeight:18,color:theme.secondaryText,marginTop:6},muted:{color:theme.secondaryText}
});
