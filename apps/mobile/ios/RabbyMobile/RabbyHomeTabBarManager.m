#import <React/RCTViewManager.h>
#import <UIKit/UIKit.h>

// UIKit owns the selection interaction, but the existing Home pager owns the pages.
@interface RabbyHomeTabBar : UIView <UITabBarDelegate>
@property (nonatomic, strong) UITabBar *tabBar;
@property (nonatomic, copy) RCTDirectEventBlock onTabSelect;
@end

@implementation RabbyHomeTabBar

- (instancetype)initWithFrame:(CGRect)frame
{
  if ((self = [super initWithFrame:frame])) {
    _tabBar = [[UITabBar alloc] initWithFrame:self.bounds];
    _tabBar.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    _tabBar.delegate = self;

    NSArray<NSString *> *icons = @[@"HomeTabOverview", @"HomeTabAssets", @"HomeTabOngoing"];
    NSMutableArray<UITabBarItem *> *items = [NSMutableArray arrayWithCapacity:icons.count];
    for (NSString *icon in icons) {
      UIImage *image = [UIImage imageNamed:icon];
      [items addObject:[[UITabBarItem alloc] initWithTitle:nil image:image tag:items.count]];
    }
    _tabBar.items = items;
    _tabBar.selectedItem = items.firstObject;
    [self addSubview:_tabBar];
  }
  return self;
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
RCT_REMAP_VIEW_PROPERTY(activeColor, tabBar.tintColor, UIColor)
RCT_REMAP_VIEW_PROPERTY(inactiveColor, tabBar.unselectedItemTintColor, UIColor)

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
