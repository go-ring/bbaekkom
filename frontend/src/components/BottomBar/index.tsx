import { Pressable, View } from 'react-native';
import CollectionActiveIcon from '../../assets/icons/navigation/collectionActive.svg';
import CollectionIcon from '../../assets/icons/navigation/collection.svg';
import HomeActiveIcon from '../../assets/icons/navigation/homeActive.svg';
import HomeIcon from '../../assets/icons/navigation/home.svg';
import ProfileActiveIcon from '../../assets/icons/navigation/profileActive.svg';
import ProfileIcon from '../../assets/icons/navigation/profile.svg';
import ReportActiveIcon from '../../assets/icons/navigation/reportActive.svg';
import ReportIcon from '../../assets/icons/navigation/report.svg';
import type { ScreenName, TabItem } from '../../types/navigation';

type BottomBarProps = {
  activeScreen: ScreenName;
  onTabPress: (screen: ScreenName) => void;
};

const TAB_ITEMS: TabItem[] = [
  { key: 'Home', label: 'Home' },
  { key: 'Collection', label: 'Collection' },
  { key: 'Report', label: 'Report' },
  { key: 'Profile', label: 'Profile' },
];

function BottomBar({ activeScreen, onTabPress }: BottomBarProps) {
  return (
    <View className="border-t border-black/5 bg-transparent px-4 pb-4">
      <View className="rounded-full bg-white p-4">
        <View className="flex-row items-center justify-between">
          {TAB_ITEMS.map((item) => {
            const isActive = item.key === activeScreen;

            return (
              <Pressable
                key={item.key}
                accessibilityLabel={item.label}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                className={`items-center justify-center rounded-full px-5 py-3 ${
                  isActive ? 'bg-background-gray' : 'bg-white'
                }`}
                hitSlop={8}
                onPress={() => onTabPress(item.key)}
                style={({ pressed }) => ({
                  opacity: pressed ? 0.82 : 1,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                })}
              >
                <TabIcon active={isActive} screen={item.key} />
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function TabIcon({ screen, active }: { screen: ScreenName; active: boolean }) {
  const Icon = getTabIcon(screen, active);

  return (
    <View className="h-9 w-9 items-center justify-center">
      <Icon height={24} width={24} />
    </View>
  );
}

function getTabIcon(screen: ScreenName, active: boolean) {
  switch (screen) {
    case 'Home':
      return active ? HomeActiveIcon : HomeIcon;
    case 'Collection':
      return active ? CollectionActiveIcon : CollectionIcon;
    case 'Report':
      return active ? ReportActiveIcon : ReportIcon;
    case 'Profile':
      return active ? ProfileActiveIcon : ProfileIcon;
    default:
      return HomeIcon;
  }
}

export default BottomBar;
