import { decodeJpegDataUri } from '@/lib/services/profilePhotoService';

jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: {},
  SaveFormat: { JPEG: 'jpeg' },
}));

describe('private avatar input validation', () => {
  const jpeg = 'data:image/jpeg;base64,/9gBA//Z'; // FF D8 01 03 FF D9

  it('decodes a JPEG to raw bytes', () => {
    expect(Array.from(decodeJpegDataUri(jpeg))).toEqual([255, 216, 1, 3, 255, 217]);
  });

  it('rejects non-JPEG and malformed data', () => {
    expect(() => decodeJpegDataUri('data:image/png;base64,/9gBA//Z')).toThrow();
    expect(() => decodeJpegDataUri('data:image/jpeg;base64,@@@@')).toThrow();
    expect(() => decodeJpegDataUri('data:image/jpeg;base64,AAAA')).toThrow();
  });

  it('rejects images above the upload limit before allocating the buffer', () => {
    expect(() => decodeJpegDataUri('data:image/jpeg;base64,' + 'A'.repeat(1_340_000))).toThrow(/1 MB/);
  });
});
