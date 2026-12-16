#import <React/RCTViewManager.h>
#import <UIKit/UIKit.h>

// UIKit owns the selection interaction, but the existing Home pager owns the pages.
@interface RabbyHomeTabBar : UIView <UITabBarDelegate>
@property (nonatomic, strong) UITabBar *tabBar;
@property (nonatomic, copy) RCTDirectEventBlock onTabSelect;
@property (nonatomic, strong) UIColor *iconActiveColor;
@property (nonatomic, strong) UIColor *iconInactiveColor;
@end

@implementation RabbyHomeTabBar {
  NSDictionary<NSNumber *, UIImage *> *_templateIcons;
}

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    _tabBar = [[UITabBar alloc] initWithFrame:self.bounds];
    _tabBar.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    _tabBar.delegate = self;

    NSArray<NSString *> *icons = @[@"HomeTabOverview", @"HomeTabAssets", @"HomeTabOngoing"];
    NSMutableArray<UITabBarItem *> *items = [NSMutableArray arrayWithCapacity:icons.count];
    NSMutableDictionary<NSNumber *, UIImage *> *templateIcons = [NSMutableDictionary dictionary];
    for (NSString *icon in icons) {
      UIImage *image = [UIImage imageNamed:icon];
      NSInteger tag = items.count;
      if (image) {
        templateIcons[@(tag)] = image;
      }
      [items addObject:[[UITabBarItem alloc] initWithTitle:nil image:image tag:tag]];
    }
    _templateIcons = templateIcons;
    _tabBar.items = items;
    _tabBar.selectedItem = items.firstObject;
    [self addSubview:_tabBar];
  }
  return self;
}

- (void)setIconActiveColor:(UIColor *)color
{
  _iconActiveColor = color;
  self.tabBar.tintColor = color;
  [self applyPreColoredIcons];
}

- (void)setIconInactiveColor:(UIColor *)color
{
  _iconInactiveColor = color;
  self.tabBar.unselectedItemTintColor = color;
  [self applyPreColoredIcons];
}

// iOS 26 Liquid Glass drops the unselected item tint and renders every icon
// with the selected tint. Baking the color into the image pixels bypasses the
// tint pipeline and keeps the native glass selection behaviour.
- (void)applyPreColoredIcons
{
  if (@available(iOS 26.0, *)) {
    for (UITabBarItem *item in self.tabBar.items) {
      UIImage *icon = _templateIcons[@(item.tag)];
      if (!icon) {
        continue;
      }
      item.image = self.iconInactiveColor ? [self image:icon tintedWithColor:self.iconInactiveColor] : icon;
      item.selectedImage = self.iconActiveColor ? [self image:icon tintedWithColor:self.iconActiveColor] : nil;
    }
  }
}

- (UIImage *)image:(UIImage *)image tintedWithColor:(UIColor *)color
{
  UIGraphicsImageRendererFormat *format = [UIGraphicsImageRendererFormat defaultFormat];
  format.opaque = NO;
  UIGraphicsImageRenderer *renderer = [[UIGraphicsImageRenderer alloc] initWithSize:image.size format:format];
  UIImage *tinted = [renderer imageWithActions:^(UIGraphicsImageRendererContext *context) {
    CGContextRef ctx = context.CGContext;
    CGRect rect = CGRectMake(0, 0, image.size.width, image.size.height);
    [image drawInRect:rect];
    CGContextSetBlendMode(ctx, kCGBlendModeSourceIn);
    CGContextSetFillColorWithColor(ctx, color.CGColor);
    CGContextFillRect(ctx, rect);
  }];
  return [tinted imageWithRenderingMode:UIImageRenderingModeAlwaysOriginal];
}

- (void)tabBar:(UITabBar *)tabBar didSelectItem:(UITabBarItem *)item
{
  if (_onTabSelect) {
    _onTabSelect(@{@"slot" : @(item.tag)});
  }
}

@end

@interface RabbyHomeTabBarManager : RCTViewManager
@end

@implementation RabbyHomeTabBarManager

RCT_EXPORT_MODULE(RabbyHomeTabBar)

- (UIView *)view
{
  return [RabbyHomeTabBar new];
}

RCT_EXPORT_VIEW_PROPERTY(onTabSelect, RCTDirectEventBlock)

RCT_CUSTOM_VIEW_PROPERTY(activeColor, UIColor, RabbyHomeTabBar)
{
  view.iconActiveColor = [RCTConvert UIColor:json];
}

RCT_CUSTOM_VIEW_PROPERTY(inactiveColor, UIColor, RabbyHomeTabBar)
{
  view.iconInactiveColor = [RCTConvert UIColor:json];
}

RCT_CUSTOM_VIEW_PROPERTY(selectedSlot, NSInteger, RabbyHomeTabBar)
{
  NSInteger slot = [RCTConvert NSInteger:json];
  NSArray<UITabBarItem *> *items = view.tabBar.items;
  if (slot >= 0 && slot < (NSInteger)items.count && view.tabBar.selectedItem != items[slot]) {
    view.tabBar.selectedItem = items[slot];
  }
}

RCT_CUSTOM_VIEW_PROPERTY(tabLabels, NSArray, RabbyHomeTabBar)
{
  NSArray<NSString *> *labels = [RCTConvert NSStringArray:json];
  for (UITabBarItem *item in view.tabBar.items) {
    item.accessibilityLabel = item.tag < (NSInteger)labels.count ? labels[item.tag] : nil;
  }
}

RCT_CUSTOM_VIEW_PROPERTY(darkMode, BOOL, RabbyHomeTabBar)
{
  view.overrideUserInterfaceStyle = [RCTConvert BOOL:json] ? UIUserInterfaceStyleDark : UIUserInterfaceStyleLight;
}

@end
