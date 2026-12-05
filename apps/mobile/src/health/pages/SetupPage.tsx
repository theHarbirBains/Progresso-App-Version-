import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PrimaryButton, SecondaryButton, TextButton } from '../../design/Button';
import { Glyph } from '../../design/Glyph';
import { Text } from '../../design/Text';
import { colors, spacing, typeScale } from '../../design/theme';
import { askForIPhoneHealth } from '../iphone/iphoneHealthRead';
import { askToConnectOura } from '../oura/OuraCard';
import { OURA_OPEN } from '../oura/ouraAvailability';
import { ouraConnected, useOura } from '../oura/ouraStore';
import { DeviceChoices } from '../preview/DeviceChoices';
import {
  anyDevice,
  DEVICE_ORDER,
  DEVICES,
  type DeviceSetup,
  hasWearable,
  needsAppleHealthSync,
  NO_DEVICES,
  phoneOnly,
} from '../preview/healthCatalog';
import { StatusPill } from '../preview/healthParts';
import { useAppleHealthSync } from '../sync/appleHealthSyncStore';
import { DeviceData, DeviceRow, type PageProps, pageStyles } from './pageParts';

// Set Up Health (Health's deeper pages, and onboarding's question): what they use, connecting
// it, and what Health will show.

/** What Health will show for a setup -- the page's sections, each on or off. */
export function sectionsFor(setup: DeviceSetup): { name: string; on: boolean }[] {
  const wearable = hasWearable(setup);
  return [
    { name: 'Training', on: true },
    { name: phoneOnly(setup) ? 'Activity and how you walk' : 'Activity', on: anyDevice(setup) },
    { name: 'Recovery signals', on: wearable },
    { name: 'Sleep', on: wearable },
    { name: 'Heart', on: wearable },
  ];
}

/** A step's heading and the line under it. */
function SetupIntro({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.setupIntro}>
      <Text style={styles.setupTitle} accessibilityRole="header">
        {title}
      </Text>
      <Text style={pageStyles.body}>{body}</Text>
    </View>
  );
}

/**
 * Set Up Health, from Health any time (the overview, Devices): what they use; connecting it --
 * Apple Health sync for a watch, or reading on the phone for an iPhone alone; then what Health
 * will show. Done saves it (health_profiles) and tailors Health to it.
 */
export function SetupPage({
  setup,
  accent,
  connectAppleHealth,
  onSave,
  onDone,
}: PageProps & { onSave: (setup: DeviceSetup) => Promise<void>; onDone: () => void }) {
  const [step, setStep] = useState<'pick' | 'connect' | 'done'>('pick');
  const [chosen, setChosen] = useState<DeviceSetup>(setup ?? NO_DEVICES);
  const [none, setNone] = useState(setup !== null && !anyDevice(setup));
  const [asked, setAsked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sync = useAppleHealthSync();
  const syncConnected = sync.connection !== null && sync.connection.status !== 'disconnected';
  const oura = useOura();
  const picked = DEVICE_ORDER.filter((key) => chosen[key]);
  const final = none ? NO_DEVICES : chosen;
  // What comes through Apple Health: a watch's sync, or an iPhone's own reading.
  const viaApple = final.iphone || needsAppleHealthSync(final);
  const ouraHere = OURA_OPEN && final.oura;

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(final);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your setup couldn’t be saved');
    } finally {
      setSaving(false);
    }
  };

  const allowIPhone = async () => {
    setError(null);
    try {
      await askForIPhoneHealth();
      setAsked(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Apple Health couldn’t be asked');
    }
  };

  return (
    <View style={styles.setup}>
      {step === 'pick' ? (
        <>
          <SetupIntro
            title="What do you use?"
            body="Pick everything you have. Health shows only what your devices measure."
          />
          <DeviceChoices
            chosen={chosen}
            none={none}
            onChange={(next) => {
              setChosen(next.chosen);
              setNone(next.none);
            }}
          />
          <PrimaryButton
            testID="health-setup-continue"
            label="Continue"
            disabled={!none && picked.length === 0}
            onPress={() => setStep(none ? 'done' : 'connect')}
            accentColor={accent}
          />
        </>
      ) : null}

      {step === 'connect' ? (
        <>
          <SetupIntro
            title={viaApple ? 'Connect Apple Health' : 'Connect Oura'}
            body={
              needsAppleHealthSync(final)
                ? 'Your watch’s data reaches Progresso through Apple Health. It’s read only, never written.'
                : viaApple
                  ? 'Your iPhone’s steps and walking are read from Apple Health on this phone, never stored.'
                  : 'Your ring’s data reaches Progresso from Oura, once you sign in there. It’s read only, never written.'
            }
          />
          <View>
            {picked.map((device, i) => (
              <View
                key={device}
                testID={`health-setup-connect-${device}`}
                style={[styles.connectDevice, i > 0 && pageStyles.divider]}
              >
                <DeviceRow device={device} line={`Through ${DEVICES[device].via}`} />
                <DeviceData device={device} accent={accent} />
              </View>
            ))}
          </View>
          {!viaApple ? null : (needsAppleHealthSync(final) ? syncConnected : asked) ? (
            <View testID="health-setup-connected" style={styles.connectedRow}>
              <StatusPill state="connected" accent={accent} />
            </View>
          ) : needsAppleHealthSync(final) ? (
            <SecondaryButton
              testID="health-setup-connect-apple"
              label="Connect Apple Health"
              icon="heart"
              onPress={() => connectAppleHealth?.()}
            />
          ) : (
            <SecondaryButton
              testID="health-setup-allow-iphone"
              label="Allow Apple Health"
              icon="heart"
              onPress={() => void allowIPhone()}
            />
          )}
          {ouraHere ? (
            ouraConnected(oura) ? (
              <View testID="health-setup-oura-connected" style={styles.connectedRow}>
                <StatusPill state="connected" accent={accent} />
              </View>
            ) : (
              <SecondaryButton
                testID="health-setup-oura-connect"
                label="Connect Oura"
                icon="link"
                loading={oura.phase === 'connecting'}
                onPress={() => askToConnectOura()}
              />
            )
          ) : null}
          {error ? <Text style={pageStyles.error}>{error}</Text> : null}
          <PrimaryButton
            testID="health-setup-next"
            label="Continue"
            onPress={() => setStep('done')}
            accentColor={accent}
          />
          <TextButton label="Connect Later" onPress={() => setStep('done')} />
        </>
      ) : null}

      {step === 'done' ? (
        <>
          <SetupIntro
            title="Your Health page"
            body="Made for what you use. Change it any time in Devices."
          />
          <View testID="health-setup-summary">
            {sectionsFor(final).map((section, i) => (
              <View key={section.name} style={[pageStyles.listRow, i > 0 && pageStyles.divider]}>
                <Text
                  style={[pageStyles.listLabel, pageStyles.flex, !section.on && styles.offText]}
                >
                  {section.name}
                </Text>
                <Glyph
                  icon={section.on ? 'check' : 'minus'}
                  size={18}
                  color={section.on ? accent : colors.textMuted}
                />
              </View>
            ))}
          </View>
          {error ? (
            <Text testID="health-setup-error" style={pageStyles.error}>
              {error}
            </Text>
          ) : null}
          <PrimaryButton
            testID="health-setup-done"
            label="Done"
            loading={saving}
            onPress={() => void finish()}
            accentColor={accent}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  offText: {
    color: colors.textMuted,
  },
  connectedRow: {
    alignItems: 'flex-start',
  },
  connectDevice: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  setup: {
    gap: spacing.lg,
  },
  setupIntro: {
    gap: spacing.xs,
  },
  setupTitle: {
    ...typeScale.title1,
    color: colors.textPrimary,
  },
});
