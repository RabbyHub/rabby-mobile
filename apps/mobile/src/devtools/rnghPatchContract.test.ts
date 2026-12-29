import fs from 'node:fs';
import path from 'node:path';

const RNGH_ROOT = path.resolve(
  __dirname,
  '../../node_modules/react-native-gesture-handler',
);
const DETECTOR = path.join(RNGH_ROOT, 'src/handlers/gestures/GestureDetector');

function read(relative: string) {
  return fs.readFileSync(path.join(RNGH_ROOT, relative), 'utf8');
}

describe('react-native-gesture-handler shared-gesture patch contract', () => {
  it('is pinned to the version the patch was written for', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.version).toBe('2.30.0');
  });

  it('keeps the patch markers and upstream anchors', () => {
    const types = read('src/handlers/gestures/GestureDetector/types.ts');
    expect(types).toContain('RABBY_RNGH_SHARED_GESTURE_PATCH');
    expect(types).toContain('attachedHandlerTags');

    const attach = read(
      'src/handlers/gestures/GestureDetector/attachHandlers.ts',
    );
    expect(attach).toContain('rabby:rngh-shared-gesture-patch');
    expect(attach).toContain('gestureConfig.initialize()');
    expect(attach).toContain('preparedGesture.attachedHandlerTags');

    const drop = read('src/handlers/gestures/GestureDetector/dropHandlers.ts');
    expect(drop).toContain('rabby:rngh-shared-gesture-patch');
    expect(drop).toContain('preparedGesture.attachedHandlerTags');

    const update = read(
      'src/handlers/gestures/GestureDetector/updateHandlers.ts',
    );
    expect(update).toContain('rabby:rngh-shared-gesture-patch');
    expect(update).toContain('preparedGesture.attachedHandlerTags');

    // Anchors the patch relies on; a missing one means RNGH was upgraded.
    const gesture = read('src/handlers/gestures/gesture.ts');
    expect(gesture).toContain('initialize()');
    expect(gesture).toContain('handlerTag = getNextHandlerTag()');
  });
});
