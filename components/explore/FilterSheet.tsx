import { X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarClockPicker } from '@/components/CalendarClockPicker';
import { activityCategories } from '@/constants/categories';
import { theme } from '@/constants/theme';
import { approvalFilters, dateFilters, sortOptions, type ExploreFilters } from '@/lib/exploreFilters';

type Props = {
  visible: boolean;
  filters: ExploreFilters;
  resultCount: number;
  onChange: (patch: Partial<ExploreFilters>) => void;
  onReset: () => void;
  onClose: () => void;
};

type ChipsProps<T extends string> = {
  options: readonly T[];
  isSelected: (option: T) => boolean;
  onPress: (option: T) => void;
};

function Chips<T extends string>({ options, isSelected, onPress }: ChipsProps<T>) {
  return (
    <View style={styles.options}>
      {options.map((option) => (
        <Pressable
          key={option}
          accessibilityRole="button"
          accessibilityState={{ selected: isSelected(option) }}
          onPress={() => onPress(option)}
          style={[styles.option, isSelected(option) && styles.optionSelected]}
        >
          <Text style={[styles.optionText, isSelected(option) && styles.optionTextSelected]}>{option}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function FilterSheet({ visible, filters, resultCount, onChange, onReset, onClose }: Props) {
  const toggleCategory = (category: string) =>
    onChange({
      categories: filters.categories.includes(category)
        ? filters.categories.filter((value) => value !== category)
        : [...filters.categories, category],
    });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss filter sheet"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={styles.sheet}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <Text style={styles.title}>Filter & sort</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close filters"
                onPress={onClose}
                style={styles.close}
              >
                <X size={20} color={theme.secondaryText} />
              </Pressable>
            </View>

            <Text style={styles.label}>Categories</Text>
            <Chips
              options={activityCategories}
              isSelected={(option) => filters.categories.includes(option)}
              onPress={toggleCategory}
            />

            <Text style={styles.label}>When</Text>
            <Chips
              options={dateFilters}
              isSelected={(option) => filters.date === option}
              onPress={(date) => onChange({ date })}
            />
            {filters.date === 'Choose date' ? (
              <CalendarClockPicker
                label="Choose date"
                kind="date"
                value={filters.customDate}
                onChange={(customDate) => onChange({ customDate })}
              />
            ) : null}

            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: filters.onlyWithSpace }}
              onPress={() => onChange({ onlyWithSpace: !filters.onlyWithSpace })}
              style={styles.switchRow}
            >
              <Text style={styles.optionText}>Only show activities with space</Text>
              <Text style={styles.switchValue}>{filters.onlyWithSpace ? 'On' : 'Off'}</Text>
            </Pressable>

            <Text style={styles.label}>Approval</Text>
            <Chips
              options={approvalFilters}
              isSelected={(option) => filters.approval === option}
              onPress={(approval) => onChange({ approval })}
            />

            <Text style={styles.label}>Sort by</Text>
            <Chips
              options={sortOptions}
              isSelected={(option) => filters.sortBy === option}
              onPress={(sortBy) => onChange({ sortBy })}
            />
          </ScrollView>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onReset}>
              <Text style={styles.reset}>Reset</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.apply}>
              <Text style={styles.applyText}>
                Show {resultCount} {resultCount === 1 ? 'activity' : 'activities'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,.4)' },
  sheet: {
    maxHeight: '90%',
    backgroundColor: theme.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 30,
  },
  header: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, color: theme.text, fontSize: 20, fontWeight: '900' },
  close: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: theme.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { color: theme.text, fontWeight: '900', marginTop: 17, marginBottom: 9 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    justifyContent: 'center',
    backgroundColor: theme.muted,
  },
  optionSelected: { backgroundColor: theme.primaryDark },
  optionText: { color: theme.secondaryText, fontWeight: '700', fontSize: 12 },
  optionTextSelected: { color: theme.surface },
  switchRow: {
    minHeight: 46,
    marginTop: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: theme.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchValue: { color: theme.primaryDark, fontWeight: '900' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 14, paddingTop: 14 },
  reset: { color: theme.primaryDark, fontWeight: '900', padding: 12 },
  apply: {
    flex: 1,
    minHeight: 46,
    borderRadius: 13,
    backgroundColor: theme.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: { color: theme.surface, fontWeight: '900' },
});
