import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react-native';
import { theme } from '@/constants/theme';

type Props = { label: string; kind: 'date' | 'time'; value: string; onChange: (value: string) => void; };
const weekdays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function CalendarClockPicker({ label, kind, value, onChange }: Props) {
  const [visible, setVisible] = useState(false);
  const [view, setView] = useState<'hours' | 'minutes'>('hours');
  const [minute, setMinute] = useState('00');
  const [hour, setHour] = useState(10);
  const [period, setPeriod] = useState<'AM' | 'PM'>('AM');
  const [month, setMonth] = useState(() => {
    if (kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [year, monthNumber] = value.split('-').map(Number);
      return { year, month: monthNumber - 1 };
    }
    const [year, monthNumber] = offsetIndiaDate(0).split('-').map(Number);
    return { year, month: monthNumber - 1 };
  });

  const days = useMemo(() => {
    const firstDay = new Date(month.year, month.month, 1).getDay();
    const count = new Date(month.year, month.month + 1, 0).getDate();
    return [...Array.from({ length: firstDay }, () => 0), ...Array.from({ length: count }, (_, index) => index + 1)];
  }, [month]);

  const open = () => {
    if (kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [year, monthNumber] = value.split('-').map(Number);
      setMonth({ year, month: monthNumber - 1 });
    }
    if (kind === 'time' && /^\d{2}:\d{2}$/.test(value)) {
      const [hour24, minuteValue] = value.split(':').map(Number);
      setHour(hour24 % 12 || 12);
      setPeriod(hour24 >= 12 ? 'PM' : 'AM');
      setMinute(String(minuteValue).padStart(2, '0'));
    }
    setView('hours');
    setVisible(true);
  };
  const selectDate = (day: number) => {
    onChange(`${month.year}-${String(month.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
    setVisible(false);
  };
  const selectTime = () => {
    const minuteNumber = Number(minute);
    if (!Number.isInteger(minuteNumber) || minuteNumber < 0 || minuteNumber > 59) return;
    const hour24 = (hour % 12) + (period === 'PM' ? 12 : 0);
    onChange(`${String(hour24).padStart(2, '0')}:${String(minuteNumber).padStart(2, '0')}`);
    setVisible(false);
  };

  const summary =
    kind === 'date' ? (value ? readableDate(value) : 'Choose a date') : value ? readableTime(value) : 'Choose a time';
  const timeItems =
    view === 'hours'
      ? Array.from({ length: 12 }, (_, index) => index + 1)
      : Array.from({ length: 60 }, (_, index) => index);

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={open} style={styles.field}>
        {kind === 'date' ? (
          <CalendarDays size={19} color={theme.primaryDark} />
        ) : (
          <Clock3 size={19} color={theme.primaryDark} />
        )}
        <View style={styles.fieldCopy}>
          <Text style={styles.fieldLabel}>{label}</Text>
          <Text style={[styles.fieldValue, !value && styles.placeholder]}>{summary}</Text>
        </View>
        <ChevronRight size={18} color={theme.secondaryText} />
      </Pressable>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.dialog}>
            {kind === 'date' ? (
              <>
                <View style={styles.header}>
                  <Text style={styles.title}>Choose date</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close date picker"
                    onPress={() => setVisible(false)}
                  >
                    <Text style={styles.cancelX}>×</Text>
                  </Pressable>
                </View>
                <View style={styles.monthRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Previous month"
                    onPress={() =>
                      setMonth((current) => {
                        const previous = new Date(current.year, current.month - 1, 1);
                        return { year: previous.getFullYear(), month: previous.getMonth() };
                      })
                    }
                    style={styles.monthArrow}
                  >
                    <ChevronLeft color={theme.text} />
                  </Pressable>
                  <Text style={styles.monthTitle}>
                    {new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(
                      new Date(month.year, month.month, 1),
                    )}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Next month"
                    onPress={() =>
                      setMonth((current) => {
                        const next = new Date(current.year, current.month + 1, 1);
                        return { year: next.getFullYear(), month: next.getMonth() };
                      })
                    }
                    style={styles.monthArrow}
                  >
                    <ChevronRight color={theme.text} />
                  </Pressable>
                </View>
                <View style={styles.calendarGrid}>
                  {weekdays.map((day, index) => (
                    <Text key={`${day}-${index}`} style={styles.weekday}>
                      {day}
                    </Text>
                  ))}
                  {days.map((day, index) => {
                    if (day === 0) return <View key={`blank-${index}`} style={styles.dayCell} />;
                    const dateValue = `${month.year}-${String(month.month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                    const disabled = dateValue < offsetIndiaDate(0);
                    return (
                      <Pressable
                        key={day}
                        accessibilityRole="button"
                        accessibilityLabel={`Choose ${readableDate(dateValue)}`}
                        accessibilityState={{ disabled, selected: value === dateValue }}
                        disabled={disabled}
                        onPress={() => selectDate(day)}
                        style={[
                          styles.dayCell,
                          value === dateValue && styles.selectedDay,
                          disabled && styles.disabledDay,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayText,
                            value === dateValue && styles.selectedDayText,
                            disabled && styles.disabledDayText,
                          ]}
                        >
                          {day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.calendarFooter}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      onChange(offsetIndiaDate(1));
                      setVisible(false);
                    }}
                  >
                    <Text style={styles.link}>Tomorrow</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setVisible(false)}>
                    <Text style={styles.muted}>Cancel</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <View style={styles.header}>
                  <Text style={styles.title}>Choose {label.toLowerCase()}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close time picker"
                    onPress={() => setVisible(false)}
                  >
                    <Text style={styles.cancelX}>×</Text>
                  </Pressable>
                </View>
                <Text style={styles.timeSummary}>
                  {hour}:{minute.padStart(2, '0')} <Text style={styles.periodText}>{period}</Text>
                </Text>
                <View style={styles.timeTabs}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: view === 'hours' }}
                    onPress={() => setView('hours')}
                    style={[styles.timeTab, view === 'hours' && styles.timeTabSelected]}
                  >
                    <Text style={[styles.timeTabText, view === 'hours' && styles.timeTabTextSelected]}>Hour</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: view === 'minutes' }}
                    onPress={() => setView('minutes')}
                    style={[styles.timeTab, view === 'minutes' && styles.timeTabSelected]}
                  >
                    <Text style={[styles.timeTabText, view === 'minutes' && styles.timeTabTextSelected]}>Minute</Text>
                  </Pressable>
                </View>
                <ScrollView style={styles.timeOptionsScroll} contentContainerStyle={styles.timeOptions}>
                  {timeItems.map((item) => {
                    const selected = view === 'hours' ? hour === item : Number(minute) === item;
                    const text = view === 'hours' ? String(item) : String(item).padStart(2, '0');
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        accessibilityLabel={view === 'hours' ? `Hour ${text}` : `Minute option ${text}`}
                        accessibilityState={{ selected }}
                        onPress={() => {
                          if (view === 'hours') {
                            setHour(item);
                            setView('minutes');
                          } else setMinute(text);
                        }}
                        style={[
                          styles.timeOption,
                          selected && styles.timeOptionSelected,
                          view === 'minutes' && styles.minuteOption,
                        ]}
                      >
                        <Text style={[styles.timeOptionText, selected && styles.timeOptionTextSelected]}>{text}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <View style={styles.timeControls}>
                  <View style={styles.minuteControl}>
                    <Text style={styles.controlLabel}>Exact minute</Text>
                    <TextInput
                      accessibilityLabel="Minute"
                      value={minute}
                      onChangeText={(text) => setMinute(text.replace(/\D/g, '').slice(0, 2))}
                      keyboardType="number-pad"
                      maxLength={2}
                      placeholder="00"
                      style={styles.minuteInput}
                    />
                  </View>
                  <View style={styles.periodButtons}>
                    {(['AM', 'PM'] as const).map((item) => (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        accessibilityState={{ selected: period === item }}
                        onPress={() => setPeriod(item)}
                        style={[styles.periodButton, period === item && styles.periodButtonSelected]}
                      >
                        <Text style={[styles.periodButtonText, period === item && styles.periodButtonTextSelected]}>
                          {item}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <View style={styles.timeFooter}>
                  <Pressable accessibilityRole="button" onPress={() => setVisible(false)}>
                    <Text style={styles.muted}>Cancel</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={selectTime} style={styles.doneButton}>
                    <Text style={styles.doneText}>Use this time</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

function readableDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day, 6, 30)));
}
function readableTime(value: string) {
  const [hour, minute] = value.split(':').map(Number);
  const date = new Date(Date.UTC(2020, 0, 1, hour, minute));
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(date);
}
function offsetIndiaDate(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

const styles = StyleSheet.create({
  field: {
    minHeight: 64,
    borderRadius: 15,
    backgroundColor: theme.surface,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fieldCopy: { flex: 1, gap: 3 },
  fieldLabel: { color: theme.text, fontSize: 12, fontWeight: '800' },
  fieldValue: { color: theme.text, fontSize: 14, fontWeight: '700' },
  placeholder: { color: theme.secondaryText, fontWeight: '500' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 16, backgroundColor: 'rgba(0,0,0,.45)' },
  dialog: { maxHeight: '94%', backgroundColor: theme.surface, borderRadius: 22, padding: 16, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: theme.text, fontSize: 19, fontWeight: '900' },
  cancelX: { color: theme.secondaryText, fontSize: 27, paddingHorizontal: 7 },
  monthRow: { minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthArrow: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  monthTitle: { color: theme.text, fontSize: 16, fontWeight: '900' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: {
    width: '14.2857%',
    height: 35,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: theme.secondaryText,
    fontSize: 12,
    fontWeight: '800',
  },
  dayCell: { width: '14.2857%', height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  disabledDay: { opacity: 0.35 },
  disabledDayText: { color: theme.secondaryText },
  dayText: { color: theme.text, fontWeight: '700' },
  selectedDay: { backgroundColor: theme.primaryDark },
  selectedDayText: { color: theme.surface },
  calendarFooter: { minHeight: 42, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { color: theme.primaryDark, fontWeight: '900', padding: 6 },
  muted: { color: theme.secondaryText, fontWeight: '700', padding: 6 },
  timeSummary: { color: theme.text, fontSize: 28, fontWeight: '900', textAlign: 'center' },
  periodText: { color: theme.primaryDark, fontSize: 18 },
  timeTabs: { flexDirection: 'row', borderRadius: 12, backgroundColor: theme.background, padding: 4 },
  timeTab: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  timeTabSelected: { backgroundColor: theme.primaryDark },
  timeTabText: { color: theme.secondaryText, fontSize: 13, fontWeight: '800' },
  timeTabTextSelected: { color: theme.surface },
  timeOptionsScroll: { maxHeight: 190, borderRadius: 13, backgroundColor: theme.background },
  timeOptions: { flexDirection: 'row', flexWrap: 'wrap', padding: 6 },
  timeOption: { width: '25%', minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  minuteOption: { width: '16.66%', minHeight: 36, borderRadius: 10 },
  timeOptionSelected: { backgroundColor: theme.primaryDark },
  timeOptionText: { color: theme.text, fontSize: 14, fontWeight: '700' },
  timeOptionTextSelected: { color: theme.surface },
  timeControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  minuteControl: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  controlLabel: { color: theme.secondaryText, fontSize: 11, fontWeight: '700' },
  minuteInput: {
    width: 48,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.background,
    color: theme.text,
    textAlign: 'center',
    fontWeight: '900',
  },
  periodButtons: { flexDirection: 'row', gap: 6 },
  periodButton: {
    minWidth: 46,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.background,
  },
  periodButtonSelected: { backgroundColor: theme.primaryDark },
  periodButtonText: { color: theme.secondaryText, fontWeight: '900' },
  periodButtonTextSelected: { color: theme.surface },
  timeFooter: { minHeight: 46, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  doneButton: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: 13,
    justifyContent: 'center',
    backgroundColor: theme.primary,
  },
  doneText: { color: theme.primaryDark, fontWeight: '900' },
});
