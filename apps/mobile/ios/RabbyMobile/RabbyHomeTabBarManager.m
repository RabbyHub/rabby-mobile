#import <React/RCTViewManager.h>
#import <UIKit/UIKit.h>

#if __IPHONE_OS_VERSION_MAX_ALLOWED >= 260000

// UIKit owns the selection interaction, but the existing Home pager owns the pages.
@interface RabbyHomeTabBar : UIView <UITabBarDelegate>
@property (nonatomic, strong) UITabBar *tabBar;
@property (nonatomic, strong) UIButton *perpsButton;
@property (nonatomic, assign) CGFloat perpsGap;
@property (nonatomic, copy) RCTDirectEventBlock onPerpsPress;
@property (nonatomic, copy) RCTDirectEventBlock onTabSelect;
@property (nonatomic, strong) UIColor *iconActiveColor;
@property (nonatomic, strong) UIColor *iconInactiveColor;
@end

@implementation RabbyHomeTabBar {
  NSDictionary<NSNumber *, UIImage *> *_templateIcons;
  CGRect _tabPillFrame;
}

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    _tabBar = [[UITabBar alloc] initWithFrame:self.bounds];
    // UIKit only uses itemWidth and itemSpacing for centered items.
    _tabBar.itemPositioning = UITabBarItemPositioningCentered;
    _tabBar.itemSpacing = 4;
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

    if (@available(iOS 26.0, *)) {
      UIButtonConfiguration *config = [UIButtonConfiguration glassButtonConfiguration];
      config.cornerStyle = UIButtonConfigurationCornerStyleCapsule;
      config.contentInsets = NSDirectionalEdgeInsetsZero;
      config.image = [UIImage imageNamed:@"HomeTabPerps"];
      _perpsButton = [UIButton buttonWithConfiguration:config primaryAction:nil];
      [_perpsButton addTarget:self action:@selector(pressPerps) forControlEvents:UIControlEventTouchUpInside];
      [self addSubview:_perpsButton];
    }
  }
  return self;
}

// The JS layout already places the bar above the home indicator, so the bar
// overlaps the bottom safe area. Ignore it here or UIKit pushes the items up.
- (UIEdgeInsets)safeAreaInsets
{
  return UIEdgeInsetsZero;
}

- (void)setPerpsGap:(CGFloat)gap
{
  _perpsGap = gap;
  [self setNeedsLayout];
}

- (void)layoutSubviews
{
  [super layoutSubviews];
  CGFloat diameter = CGRectGetHeight(self.bounds);
  CGFloat available = CGRectGetWidth(self.bounds) - _perpsGap - diameter;
  const CGFloat preferredTabWidth = 80;
  NSUInteger count = _tabBar.items.count;
  CGFloat tabsWidth = MIN(count * preferredTabWidth, MAX(0, available));
  // Leave the same inset at both ends as between adjacent items.
  CGFloat itemWidth = (tabsWidth - (count + 1) * _tabBar.itemSpacing) / count;
  if (itemWidth > 0 && _tabBar.itemWidth != itemWidth) {
    _tabBar.itemWidth = itemWidth;
  }
  CGFloat x = (available - tabsWidth) / 2;
  _tabPillFrame = CGRectMake(x, 0, tabsWidth, diameter);
  // The standalone iOS 26 bar reserves ~20pt on each side and 21pt below
  // its glass. Expand only UIKit's frame, not the pill's layout or hit area.
  _tabBar.frame = UIEdgeInsetsInsetRect(_tabPillFrame, UIEdgeInsetsMake(0, -20, -21, -20));
  _perpsButton.frame = CGRectMake(CGRectGetMaxX(_tabPillFrame) + _perpsGap, 0, diameter, diameter);
}

- (BOOL)pointInside:(CGPoint)point withEvent:(UIEvent *)event
{
  return CGRectContainsPoint(_tabPillFrame, point) || CGRectContainsPoint(_perpsButton.frame, point);
}

- (void)pressPerps
{
  if (_onPerpsPress) {
    _onPerpsPress(@{});
  }
}

- (void)setIconActiveColor:(UIColor *)color
{
  _iconActiveColor = color;
  self.tabBar.tintColor = color;
  self.perpsButton.tintColor = color;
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

@interface RabbyHomeBottomBarManager : RCTViewManager
@end

@implementation RabbyHomeBottomBarManager

RCT_EXPORT_MODULE(RabbyHomeBottomBar)

- (UIView *)view
{
  return [RabbyHomeTabBar new];
}

RCT_EXPORT_VIEW_PROPERTY(onTabSelect, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(onPerpsPress, RCTDirectEventBlock)
RCT_EXPORT_VIEW_PROPERTY(perpsGap, CGFloat)
RCT_REMAP_VIEW_PROPERTY(perpsLabel, perpsButton.accessibilityLabel, NSString)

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

#endif
