// RNHelpers.mm
#import "RNHelpers.h"
#import <CoreImage/CoreImage.h>
#import <Foundation/Foundation.h>
#import <ImageIO/ImageIO.h>
#import <UIKit/UIKit.h>
#import <Vision/Vision.h>
#import <os/log.h>
#import <objc/runtime.h>

static const NSUInteger RNHelpersMaxQRCodePayloads = 10;

#pragma mark - Gesture residue diagnostics (non-production only)

// Watches the native side of react-native-gesture-handler for handlers that
// stay registered / attached after their view is recycled or after a drop.
// Logs every hit and keeps a bounded ring buffer for the floating diagnostic
// panel. Detection is native-only; JS just renders the snapshot.

static NSArray<NSDictionary *> *RNHelpersCollectRNGHRecognizers(UIView *view, BOOL recursive);

static NSMutableArray<NSDictionary *> *RNGRResidueRecords(void) {
    static NSMutableArray<NSDictionary *> *records;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        records = [NSMutableArray array];
    });
    return records;
}

static NSMutableSet<NSNumber *> *RNGRLiveHandlerTags(void) {
    static NSMutableSet<NSNumber *> *tags;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        tags = [NSMutableSet set];
    });
    return tags;
}

static NSInteger RNGRNextResidueId = 1;
static BOOL RNGRProbeEnabledByJS = YES;
static dispatch_once_t RNGRInstallOnce;
static BOOL RNGRInstalled = NO;

static BOOL RNGRIsNonProductionBuild(void) {
    static BOOL result;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        NSString *bundleId = [NSBundle mainBundle].bundleIdentifier ?: @"";
        result = ![bundleId isEqualToString:@"com.debank.rabby-mobile"];
    });
    return result;
}

static BOOL RNGRProbeActive(void) {
    return RNGRIsNonProductionBuild() && RNGRProbeEnabledByJS;
}

static BOOL RNGRIsRNGHRecognizer(UIGestureRecognizer *recognizer) {
    if (recognizer == nil) {
        return NO;
    }
    Class handlerClass = NSClassFromString(@"RNGestureHandler");
    if (handlerClass != nil && [recognizer.delegate isKindOfClass:handlerClass]) {
        return YES;
    }
    NSString *className = NSStringFromClass([recognizer class]) ?: @"";
    // react-native-screens has its own RNS* recognizers; never count those.
    if ([className hasPrefix:@"RNS"]) {
        return NO;
    }
    return [className hasPrefix:@"RNDummy"] ||
           [className hasPrefix:@"RNBetter"] ||
           [className hasPrefix:@"RNManual"] ||
           [className isEqualToString:@"RNRootViewGestureRecognizer"];
}

static NSNumber *RNGRReactTag(UIView *view) {
    if (view == nil) {
        return @0;
    }
    @try {
        id tag = [view valueForKey:@"reactTag"];
        if ([tag isKindOfClass:[NSNumber class]]) {
            return tag;
        }
    } @catch (__unused NSException *exception) {
    }
    return @0;
}

static void RNHelpersCollectInto(UIView *view, NSMutableArray<NSDictionary *> *out, BOOL recursive) {
    if (view == nil) {
        return;
    }
    for (UIGestureRecognizer *recognizer in view.gestureRecognizers) {
        if (!RNGRIsRNGHRecognizer(recognizer)) {
            continue;
        }
        id handler = nil;
        Class handlerClass = NSClassFromString(@"RNGestureHandler");
        if (handlerClass != nil && [recognizer.delegate isKindOfClass:handlerClass]) {
            handler = recognizer.delegate;
        }
        NSNumber *tag = nil;
        @try {
            if (handler != nil) {
                tag = [handler valueForKey:@"tag"];
            }
        } @catch (__unused NSException *exception) {
        }
        [out addObject:@{
            // Keep the recognizer alive until the post-recycle confirmation
            // check so we can tell whether RNGH unbound it just afterwards.
            @"recognizer": recognizer,
            @"recognizerClass": NSStringFromClass([recognizer class]) ?: @"",
            @"handlerClass": handler != nil ? NSStringFromClass([handler class]) : @"",
            @"handlerTag": tag ?: @0,
            @"hasHandler": @(handler != nil),
        }];
    }
    if (!recursive) {
        return;
    }
    for (UIView *subview in view.subviews) {
        RNHelpersCollectInto(subview, out, YES);
    }
}

static NSArray<NSDictionary *> *RNHelpersCollectRNGHRecognizers(UIView *view, BOOL recursive) {
    NSMutableArray<NSDictionary *> *out = [NSMutableArray array];
    RNHelpersCollectInto(view, out, recursive);
    return out;
}

static void RNGRRecordResidue(NSString *event,
                              NSString *viewClass,
                              NSNumber *reactTag,
                              NSArray<NSDictionary *> *recognizers,
                              NSNumber *newHandlerTag,
                              NSNumber *capturedAtMs) {
    if (recognizers.count == 0 || !RNGRProbeActive()) {
        return;
    }
    NSMutableArray<NSNumber *> *staleTags = [NSMutableArray array];
    NSMutableArray<NSNumber *> *leakedTags = [NSMutableArray array];
    NSMutableArray<NSString *> *descriptions = [NSMutableArray array];
    NSSet<NSNumber *> *liveTags = [RNGRLiveHandlerTags() copy];
    for (NSDictionary *rec in recognizers) {
        NSNumber *tag = rec[@"handlerTag"];
        if (tag != nil && tag.integerValue != 0) {
            [staleTags addObject:tag];
            if ([liveTags containsObject:tag]) {
                [leakedTags addObject:tag];
            }
        }
        [descriptions addObject:[NSString stringWithFormat:@"%@/%@#%@",
            rec[@"recognizerClass"], rec[@"handlerClass"], tag ?: @"-"]];
    }
    NSDictionary *record = @{
        @"id": @(RNGRNextResidueId++),
        @"event": event ?: @"unknown",
        @"viewClass": viewClass ?: @"",
        @"reactTag": reactTag ?: @0,
        @"staleHandlerTags": staleTags,
        @"leakedHandlerTags": leakedTags,
        @"newHandlerTag": newHandlerTag ?: @0,
        @"message": [descriptions componentsJoinedByString:@", "],
        @"at": capturedAtMs ?: @((long long)([[NSDate date] timeIntervalSince1970] * 1000)),
    };
    NSMutableArray<NSDictionary *> *records = RNGRResidueRecords();
    [records addObject:record];
    while (records.count > 50) {
        [records removeObjectAtIndex:0];
    }
    os_log_t log = os_log_create("com.debank.rabby-mobile", "gesture-residue");
    NSString *line = [NSString stringWithFormat:
        @"[RNGestureResidue] id=%@ event=%@ view=%@ tag=%@ stale=%@ leaked=%@ new=%@ details=%@",
        record[@"id"], record[@"event"], record[@"viewClass"], record[@"reactTag"],
        staleTags, leakedTags, record[@"newHandlerTag"], record[@"message"]];
    os_log(log, "[RNGestureResidue] %{public}@", line);
}

static void RNGRConfirmRecycleResidue(NSString *viewClass,
                                      NSNumber *reactTag,
                                      NSArray<NSDictionary *> *recognizers,
                                      NSNumber *capturedAtMs) {
    if (!RNGRProbeActive()) {
        return;
    }
    NSMutableArray<NSDictionary *> *stillAttached = [NSMutableArray array];
    for (NSDictionary *rec in recognizers) {
        UIGestureRecognizer *recognizer = rec[@"recognizer"];
        if (![recognizer isKindOfClass:[UIGestureRecognizer class]]) {
            continue;
        }
        UIView *view = recognizer.view;
        if (view != nil && [view.gestureRecognizers containsObject:recognizer]) {
            [stillAttached addObject:rec];
        }
    }
    os_log_t log = os_log_create("com.debank.rabby-mobile", "gesture-residue");
    if (stillAttached.count == 0) {
        os_log(log, "[RNGestureResidue] candidate cleared view=%{public}@ tag=%@ (unbound before confirm)",
               viewClass ?: @"", reactTag ?: @0);
        return;
    }
    RNGRRecordResidue(@"view-recycled-with-recognizer", viewClass, reactTag, stillAttached,
                      nil, capturedAtMs);
}

static void RNGRSwizzle(Class cls, SEL originalSelector, SEL swizzledSelector) {
    Method original = class_getInstanceMethod(cls, originalSelector);
    Method swizzled = class_getInstanceMethod(cls, swizzledSelector);
    if (original == nullptr || swizzled == nullptr) {
        return;
    }
    method_exchangeImplementations(original, swizzled);
}

@interface UIView (RNGestureResidueProbe)
- (void)rngr_prepareForRecycle;
@end

@implementation UIView (RNGestureResidueProbe)
- (void)rngr_prepareForRecycle {
    NSString *viewClass = NSStringFromClass([self class]) ?: @"";
    NSNumber *reactTag = nil;
    @try {
        reactTag = [self valueForKey:@"reactTag"];
    } @catch (__unused NSException *exception) {
    }
    // Capture before the original recycle runs: anything still attached at
    // this point is being handed to the Fabric view pool with a recognizer.
    NSArray<NSDictionary *> *found = RNGRProbeActive() ? RNHelpersCollectRNGHRecognizers(self, YES) : @[];
    [self rngr_prepareForRecycle];
    if (found.count > 0) {
        // RNGH batches its native operations and flushes them in a UI block on
        // the next mounting pass, which runs after Fabric recycles the view.
        // Confirm on a later main-queue turn so a recognizer that RNGH drops
        // right after this recycle is not reported as a leak.
        NSNumber *capturedAtMs = @((long long)([[NSDate date] timeIntervalSince1970] * 1000));
        NSString *viewClassCopy = [viewClass copy];
        NSNumber *reactTagCopy = [reactTag copy];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.1 * NSEC_PER_SEC)),
                       dispatch_get_main_queue(), ^{
            RNGRConfirmRecycleResidue(viewClassCopy, reactTagCopy, found, capturedAtMs);
        });
    }
}
@end

@interface NSObject (RNGestureResidueProbeManager)
- (void)rngr_createGestureHandler:(NSString *)handlerName tag:(NSNumber *)handlerTag config:(NSDictionary *)config;
- (void)rngr_attachGestureHandler:(NSNumber *)handlerTag toViewWithTag:(NSNumber *)viewTag withActionType:(NSInteger)actionType;
- (void)rngr_dropGestureHandler:(NSNumber *)handlerTag;
@end

@implementation NSObject (RNGestureResidueProbeManager)
- (void)rngr_createGestureHandler:(NSString *)handlerName tag:(NSNumber *)handlerTag config:(NSDictionary *)config {
    [self rngr_createGestureHandler:handlerName tag:handlerTag config:config];
    if (RNGRProbeActive() && handlerTag != nil) {
        [RNGRLiveHandlerTags() addObject:handlerTag];
    }
}

- (void)rngr_attachGestureHandler:(NSNumber *)handlerTag toViewWithTag:(NSNumber *)viewTag withActionType:(NSInteger)actionType {
    [self rngr_attachGestureHandler:handlerTag toViewWithTag:viewTag withActionType:actionType];
}

- (void)rngr_dropGestureHandler:(NSNumber *)handlerTag {
    id handler = nil;
    if (RNGRProbeActive()) {
        @try {
            handler = [self performSelector:@selector(handlerWithTag:) withObject:handlerTag];
        } @catch (__unused NSException *exception) {
        }
    }
    [self rngr_dropGestureHandler:handlerTag];
    [RNGRLiveHandlerTags() removeObject:handlerTag];
    if (RNGRProbeActive() && handler != nil) {
        UIGestureRecognizer *recognizer = nil;
        @try {
            recognizer = [handler valueForKey:@"recognizer"];
        } @catch (__unused NSException *exception) {
        }
        UIView *view = recognizer.view;
        if (recognizer != nil && view != nil &&
            [view.gestureRecognizers containsObject:recognizer]) {
            NSDictionary *rec = @{
                @"recognizerClass": NSStringFromClass([recognizer class]) ?: @"",
                @"handlerClass": NSStringFromClass([handler class]) ?: @"",
                @"handlerTag": handlerTag ?: @0,
                @"hasHandler": @YES,
            };
            RNGRRecordResidue(@"drop-left-recognizer",
                              NSStringFromClass([view class]) ?: @"",
                              RNGRReactTag(view),
                              @[rec],
                              nil,
                              nil);
        }
    }
}
@end

static void RNGRInstallProbe(void) {
    dispatch_once(&RNGRInstallOnce, ^{
        if (!RNGRIsNonProductionBuild()) {
            return;
        }
        Class viewClass = NSClassFromString(@"RCTViewComponentView");
        if (viewClass != nil) {
            RNGRSwizzle(viewClass, @selector(prepareForRecycle), @selector(rngr_prepareForRecycle));
        }
        Class managerClass = NSClassFromString(@"RNGestureHandlerManager");
        if (managerClass != nil) {
            RNGRSwizzle(managerClass,
                        @selector(createGestureHandler:tag:config:),
                        @selector(rngr_createGestureHandler:tag:config:));
            RNGRSwizzle(managerClass,
                        @selector(attachGestureHandler:toViewWithTag:withActionType:),
                        @selector(rngr_attachGestureHandler:toViewWithTag:withActionType:));
            RNGRSwizzle(managerClass, @selector(dropGestureHandler:), @selector(rngr_dropGestureHandler:));
        }
        RNGRInstalled = (viewClass != nil || managerClass != nil);
        os_log_t log = os_log_create("com.debank.rabby-mobile", "gesture-residue");
        os_log(log, "[RNGestureResidue] probe installed view=%{public}@ manager=%{public}@",
               viewClass ? @"yes" : @"no", managerClass ? @"yes" : @"no");
    });
}

__attribute__((constructor)) static void RNGRInstallProbeDeferred(void) {
    // Defer until the app's dynamic frameworks are loaded.
    dispatch_async(dispatch_get_main_queue(), ^{
        RNGRInstallProbe();
    });
}

static NSArray<NSString *> *RNHelpersDetectQRCodesWithVision(CGImageRef image, CGImagePropertyOrientation orientation) {
    VNDetectBarcodesRequest *request = [[VNDetectBarcodesRequest alloc] init];
    request.symbologies = @[VNBarcodeSymbologyQR];
    VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithCGImage:image
                                                                        orientation:orientation
                                                                            options:@{}];
    if (![handler performRequests:@[request] error:nil]) {
        return nil;
    }

    NSMutableOrderedSet<NSString *> *payloads = [NSMutableOrderedSet orderedSet];
    for (VNBarcodeObservation *observation in request.results) {
        NSString *payload = observation.payloadStringValue;
        if (payload.length > 0) {
            [payloads addObject:payload];
        }
        if (payloads.count >= RNHelpersMaxQRCodePayloads) {
            break;
        }
    }
    return payloads.array;
}

// Vision can fail on some simulators; CIDetector keeps decoding available there.
static NSArray<NSString *> *RNHelpersDetectQRCodesWithCIDetector(CGImageRef image, CGImagePropertyOrientation orientation) {
    CIDetector *detector = [CIDetector detectorOfType:CIDetectorTypeQRCode
                                              context:nil
                                              options:@{CIDetectorAccuracy: CIDetectorAccuracyHigh}];
    CIImage *ciImage = [[CIImage imageWithCGImage:image] imageByApplyingOrientation:orientation];
    NSMutableOrderedSet<NSString *> *payloads = [NSMutableOrderedSet orderedSet];
    for (CIFeature *feature in [detector featuresInImage:ciImage]) {
        if (![feature isKindOfClass:[CIQRCodeFeature class]]) {
            continue;
        }
        NSString *payload = ((CIQRCodeFeature *)feature).messageString;
        if (payload.length > 0) {
            [payloads addObject:payload];
        }
        if (payloads.count >= RNHelpersMaxQRCodePayloads) {
            break;
        }
    }
    return payloads.array;
}

static NSArray<NSString *> *RNHelpersDetectQRCodes(NSURL *fileURL) {
    CGImageSourceRef source = CGImageSourceCreateWithURL((__bridge CFURLRef)fileURL, NULL);
    if (source == NULL) {
        return nil;
    }

    CGImagePropertyOrientation orientation = kCGImagePropertyOrientationUp;
    NSDictionary *properties = CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(source, 0, NULL));
    NSNumber *orientationValue = properties[(NSString *)kCGImagePropertyOrientation];
    if (orientationValue != nil) {
        orientation = (CGImagePropertyOrientation)orientationValue.unsignedIntValue;
    }

    CGImageRef image = CGImageSourceCreateImageAtIndex(source, 0, NULL);
    CFRelease(source);
    if (image == NULL) {
        return nil;
    }

    NSArray<NSString *> *payloads = RNHelpersDetectQRCodesWithVision(image, orientation);
    if (payloads == nil) {
        payloads = RNHelpersDetectQRCodesWithCIDetector(image, orientation);
    }
    CGImageRelease(image);
    return payloads;
}

// Only remove files created inside this app's temporary directory, e.g. the
// copy react-native-image-picker writes after the user picks a photo.
static void RNHelpersRemoveTemporaryFile(NSURL *fileURL) {
    NSString *tmpPath = [[NSURL fileURLWithPath:NSTemporaryDirectory()] URLByResolvingSymlinksInPath].path;
    NSString *filePath = [fileURL URLByResolvingSymlinksInPath].path;
    if (tmpPath.length == 0 || filePath.length == 0) {
        return;
    }
    NSString *tmpPrefix = [tmpPath hasSuffix:@"/"] ? tmpPath : [tmpPath stringByAppendingString:@"/"];
    if (![filePath hasPrefix:tmpPrefix]) {
        return;
    }
    [[NSFileManager defaultManager] removeItemAtPath:filePath error:nil];
}

@implementation RNHelpers

@synthesize viewRegistry_DEPRECATED = _viewRegistry_DEPRECATED;

// To export a module named RNHelpers
RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup {
    return NO;
}

- (NSDictionary *)constantsToExport {
    NSURL *buildInfoURL = [[NSBundle mainBundle] URLForResource:@"rabby-build-info" withExtension:@"json"];
    NSDictionary *buildInfo = @{};

    if (buildInfoURL != nil) {
        NSData *buildInfoData = [NSData dataWithContentsOfURL:buildInfoURL];
        if (buildInfoData != nil) {
            id decodedBuildInfo = [NSJSONSerialization JSONObjectWithData:buildInfoData options:0 error:nil];
            if ([decodedBuildInfo isKindOfClass:[NSDictionary class]]) {
                buildInfo = decodedBuildInfo;
            }
        }
    }

    return @{ @"buildInfo": buildInfo };
}

#pragma mark - Public API
RCT_EXPORT_METHOD(measureViewRelativeTo:(double)anchorTag
                  viewportTag:(double)viewportTag
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
    dispatch_async(dispatch_get_main_queue(), ^{
        UIView *anchor = [self.viewRegistry_DEPRECATED viewForReactTag:@(anchorTag)];
        UIView *viewport = [self.viewRegistry_DEPRECATED viewForReactTag:@(viewportTag)];
        if (anchor == nil || viewport == nil || anchor.window == nil || viewport.window == nil) {
            reject(@"E_VIEW_UNAVAILABLE", @"Tooltip views are not mounted", nil);
            return;
        }
        CGRect rect = [anchor convertRect:anchor.bounds toView:viewport];
        resolve(@{@"x": @(rect.origin.x), @"y": @(rect.origin.y),
                  @"width": @(rect.size.width), @"height": @(rect.size.height)});
    });
}

RCT_EXPORT_METHOD(forceExitApp) {
    exit(0);
}

RCT_EXPORT_METHOD(setGestureResidueProbeEnabled:(BOOL)enabled) {
    RNGRInstallProbe();
    RNGRProbeEnabledByJS = enabled;
    os_log_t log = os_log_create("com.debank.rabby-mobile", "gesture-residue");
    os_log(log, "[RNGestureResidue] probe enabled=%{public}@", enabled ? @"YES" : @"NO");
}

RCT_EXPORT_METHOD(getGestureResidueSnapshot:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
    RNGRInstallProbe();
    dispatch_async(dispatch_get_main_queue(), ^{
        NSArray<NSDictionary *> *residues = [RNGRResidueRecords() copy];
        resolve(@{
            @"enabled": @(RNGRProbeActive()),
            @"residues": residues,
        });
    });
}

RCT_EXPORT_METHOD(setSensitiveClipboard:(NSString *)text
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
    dispatch_async(dispatch_get_main_queue(), ^{
        [[UIPasteboard generalPasteboard] setItems:@[@{@"public.utf8-plain-text": text}]
                                          options:@{
            UIPasteboardOptionExpirationDate: [NSDate dateWithTimeIntervalSinceNow:10 * 60]
        }];
        resolve(nil);
    });
}

RCT_EXPORT_METHOD(iosExcludeFileFromBackup:
  (NSString *)filePath
  resolver:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
) {
    NSURL *fileURL = [NSURL fileURLWithPath:filePath];
    NSError *error = nil;
    BOOL success = [fileURL setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:&error];

    if (success) {
        resolve(@YES);
    } else {
        reject(@"Error", @"Failed to exclude file from backup", error);
    }
}

RCT_EXPORT_METHOD(decodeQRCodeFromImageFile:(NSString *)fileUri
                  deleteAfterDecode:(BOOL)deleteAfterDecode
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        NSURL *fileURL = [NSURL URLWithString:fileUri];
        if (fileURL == nil || !fileURL.isFileURL) {
            reject(@"E_QRCODE_INVALID_URI", @"Image uri must be a local file", nil);
            return;
        }

        NSArray<NSString *> *payloads = nil;
        @autoreleasepool {
            payloads = RNHelpersDetectQRCodes(fileURL);
        }
        if (deleteAfterDecode) {
            RNHelpersRemoveTemporaryFile(fileURL);
        }

        if (payloads == nil) {
            reject(@"E_QRCODE_READ_IMAGE", @"Failed to read image", nil);
            return;
        }
        resolve(payloads);
    });
}

// // @notice: not tested
// RCT_EXPORT_METHOD(iosExcludeDirectoryFromBackup:(NSString *)directoryPath resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
//     NSFileManager *fileManager = [NSFileManager defaultManager];
// //    NSError *retError = nil;

//     // Check if the path exists and is a directory
//     BOOL isDirectory;
//     if (![fileManager fileExistsAtPath:directoryPath isDirectory:&isDirectory] || !isDirectory) {
//         reject(@"Error", @"Provided path does not exist or is not a directory.", nil);
//         return;
//     }

//     // Recursive function for traversing directories
//     void (^excludeFiles)(NSString *) = ^(NSString *path) {
//         NSArray<NSString *> *contents = [fileManager contentsOfDirectoryAtPath:path error:nil];
//         if (!contents) {
//             // If unable to read directory contents, try to get error information
//             NSError *readError;
//             NSString *readErrorMessage = [NSString stringWithFormat:@"Failed to read directory contents at %@", path];
//             if (![fileManager contentsOfDirectoryAtPath:path error:&readError]) {
//                 reject(@"Error", readErrorMessage, readError);
//                 return;
//             }
//         }

//         for (NSString *item in contents) {
//             NSString *itemPath = [path stringByAppendingPathComponent:item];
//             BOOL itemIsDirectory;
//             if ([fileManager fileExistsAtPath:itemPath isDirectory:&itemIsDirectory]) {
//                 if (itemIsDirectory) {
//                     // Recursively call itself to handle subdirectories
//                     excludeFiles(itemPath);
//                 } else {
//                     NSURL *fileURL = [NSURL fileURLWithPath:itemPath];
//                     NSError *setResourceError;
//                     BOOL success = [fileURL setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:&setResourceError];
//                     if (!success) {
//                         reject(@"Error", [NSString stringWithFormat:@"Failed to exclude %@ from backup.", itemPath], setResourceError);
//                         return;
//                     }
//                 }
//             }
//         }
//     };

//     excludeFiles(directoryPath);
//     resolve(@YES);
// }
@end
