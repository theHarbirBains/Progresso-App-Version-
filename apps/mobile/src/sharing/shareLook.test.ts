import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SHARE_LOOK, readShareLook, writeShareLook } from './shareLook';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('the share look kept on the phone', () => {
  it('starts on Spotlight over the theme photo, and keeps a choice per person', async () => {
    expect(await readShareLook('user-1')).toEqual(DEFAULT_SHARE_LOOK);
    expect(DEFAULT_SHARE_LOOK).toEqual({
      template: 'top-sets',
      background: 'theme',
      backdrop: null,
    });
    await writeShareLook('user-1', { template: 'band', background: 'clear', backdrop: 'midnight' });
    expect(await readShareLook('user-1')).toEqual({
      template: 'band',
      background: 'clear',
      backdrop: 'midnight',
    });
    expect(await readShareLook('user-2')).toEqual(DEFAULT_SHARE_LOOK);
  });

  it('reads anything it does not know as the default', async () => {
    await AsyncStorage.setItem(
      '@progresso/shareLook/user-1',
      JSON.stringify({ template: 'poster', background: 'video' }),
    );
    expect(await readShareLook('user-1')).toEqual(DEFAULT_SHARE_LOOK);
    await AsyncStorage.setItem('@progresso/shareLook/user-1', 'not json');
    expect(await readShareLook('user-1')).toEqual(DEFAULT_SHARE_LOOK);
  });
});
