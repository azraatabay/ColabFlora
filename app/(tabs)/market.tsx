import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { Image } from 'expo-image';
import { Store, Droplets, Coins } from 'lucide-react-native';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useEconomyStore } from '@/store/useEconomyStore';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { auth, db } from '@/firebaseConfig';
import { doc, updateDoc, setDoc, getDoc, increment } from 'firebase/firestore';

const SHOP_ITEMS = [
    { id: 'water', name: 'Can Suyu', price: 5, icon: Droplets, type: 'water', isImage: false },
    // Common
    { id: 'tulip', name: 'Lale Tohumu', price: 30, icon: require('@/assets/images/Lale_1.png'), type: 'seed', isImage: true },
    { id: 'daffodil', name: 'Nergis Tohumu', price: 40, icon: require('@/assets/images/Nergis_1.png'), type: 'seed', isImage: true },
    { id: 'daisy', name: 'Papatya Tohumu', price: 50, icon: require('@/assets/images/Papatya_1.png'), type: 'seed', isImage: true },
    // Rare
    { id: 'mushroom', name: 'Mantar Tohumu', price: 150, icon: require('@/assets/images/Mantar_1.png'), type: 'seed', isImage: true },
    { id: 'rose', name: 'Gül Tohumu', price: 200, icon: require('@/assets/images/gül_1.png'), type: 'seed', isImage: true },
    // Legendary
    { id: 'hyacinth', name: 'Sümbül Tohumu', price: 400, icon: require('@/assets/images/Sümbül_1.png'), type: 'seed', isImage: true },
    { id: 'cactus', name: 'Kaktüs Tohumu', price: 500, icon: require('@/assets/images/Kaktüs_1.png'), type: 'seed', isImage: true },
];

export default function MarketScreen() {
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const [processingItems, setProcessingItems] = React.useState<Record<string, boolean>>({});

    const { flora, spendFlora, addWater, buySeedToInventory } = useEconomyStore();

    // Debounce refs for Water optimization
    const pendingWaterRef = React.useRef(0);
    const pendingFloraRef = React.useRef(0);
    const debounceTimerRef = React.useRef<any>(null);

    const handleBuy = async (item: any) => {
        const user = auth.currentUser;
        if (!user) {
            Alert.alert("Hata", "Lütfen önce giriş yapın.");
            return;
        }

        // ── Can Suyu (Water) için Optimistic UI & Debounce Yapısı ──
        if (item.type === 'water') {
            if (flora < item.price) {
                Alert.alert("Yetersiz Flora", "Bu ürünü almak için daha fazla çalışmalısın.");
                return;
            }

            // 1. Otimistik UI (Anında State Güncelleme, bekleme yok, asenkron bloke yok)
            useEconomyStore.setState(state => ({
                flora: state.flora - item.price,
                water: state.water + 1
            }));

            // 2. Bekleyen verileri toplama
            pendingWaterRef.current += 1;
            pendingFloraRef.current += item.price;

            // 3. Debounce: Önceki Timer'ı temizle
            if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);

            debounceTimerRef.current = setTimeout(async () => {
                const waterToSync = pendingWaterRef.current;
                const floraToSync = pendingFloraRef.current;
                
                // Zamanlayıcı çalıştığı an ref'leri sıfırla ki yeni tıklamalar birikmeye devam etsin
                pendingWaterRef.current = 0;
                pendingFloraRef.current = 0;

                try {
                    // Firebase'e tek seferde toplu yazma
                    const userRef = doc(db, 'users', user.uid);
                    await updateDoc(userRef, {
                        totalFlora: increment(-floraToSync)
                    });

                    const waterRef = doc(db, 'users', user.uid, 'inventory', 'water');
                    const waterDoc = await getDoc(waterRef);
                    if (waterDoc.exists()) {
                        await updateDoc(waterRef, { quantity: increment(waterToSync) });
                    } else {
                        await setDoc(waterRef, { type: 'water', quantity: waterToSync });
                    }
                } catch (error) {
                    // 4. Hata Kontrolü ve Rollback
                    useEconomyStore.setState(state => ({
                        flora: state.flora + floraToSync,
                        water: state.water - waterToSync
                    }));
                    console.error("Su satın alımında hata, state geri alındı:", error);
                }
            }, 500);

            return; // Su işlemi biter
        }

        // ── Tohumlar için (Eski Normal Akış) ──
        if (processingItems[item.id]) return;

        if (flora >= item.price) {
            setProcessingItems(prev => ({ ...prev, [item.id]: true }));

            useEconomyStore.setState(state => {
                const newFlora = state.flora - item.price;
                let newOwnedSeeds = state.ownedSeeds;
                const existingSeedIndex = state.ownedSeeds.findIndex(s => s.id === item.id);
                if (existingSeedIndex >= 0) {
                    newOwnedSeeds = [...state.ownedSeeds];
                    newOwnedSeeds[existingSeedIndex] = {
                        ...newOwnedSeeds[existingSeedIndex],
                        quantity: newOwnedSeeds[existingSeedIndex].quantity + 1
                    };
                } else {
                    newOwnedSeeds = [...state.ownedSeeds, { id: item.id, type: item.id, quantity: 1 }];
                }

                return { flora: newFlora, ownedSeeds: newOwnedSeeds };
            });

            try {
                const success = await buySeedToInventory(user.uid, item.id, item.price, item.type);
                if (!success) throw new Error("Satın alma başarısız");
                
                Alert.alert("Satın Alım Başarılı! 🛍️", `${item.name} Tohum Çantana eklendi!`);
            } catch (error) {
                useEconomyStore.setState(state => {
                    const restoredFlora = state.flora + item.price;
                    let restoredOwnedSeeds = state.ownedSeeds;
                    const existingSeedIndex = state.ownedSeeds.findIndex(s => s.id === item.id);
                    if (existingSeedIndex >= 0) {
                        restoredOwnedSeeds = [...state.ownedSeeds];
                        if (restoredOwnedSeeds[existingSeedIndex].quantity > 1) {
                            restoredOwnedSeeds[existingSeedIndex] = {
                                ...restoredOwnedSeeds[existingSeedIndex],
                                quantity: restoredOwnedSeeds[existingSeedIndex].quantity - 1
                            };
                        } else {
                            restoredOwnedSeeds.splice(existingSeedIndex, 1);
                        }
                    }
                    return { flora: restoredFlora, ownedSeeds: restoredOwnedSeeds };
                });
                Alert.alert("Hata", "Satın alma işlemi tamamlanamadı.");
            } finally {
                setProcessingItems(prev => ({ ...prev, [item.id]: false }));
            }
        } else {
            Alert.alert("Yetersiz Flora", "Bu ürünü almak için daha fazla çalışmalısın.");
        }
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
                <Text style={[styles.title, { color: theme.text }]}>Tohum ve Su Marketi</Text>
                <View style={styles.pointsBadge}>
                    <Coins size={24} color="#FFD700" style={{ marginRight: 5 }} />
                    <Text style={[styles.pointsText, { color: theme.text }]}>{flora} Flora</Text>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.listContainer}>
                {SHOP_ITEMS.map((item) => (
                    <View key={item.id} style={[styles.itemCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                        <View style={[styles.iconContainer, { backgroundColor: theme.background }]}>
                            {item.isImage ? (
                                <Image source={item.icon} style={styles.imageIcon} contentFit="contain" transition={200} />
                            ) : (
                                <item.icon size={48} color={item.type === 'water' ? '#4FA7FF' : theme.accent} />
                            )}
                        </View>
                        <View style={styles.itemInfo}>
                            <Text style={[styles.itemName, { color: theme.text }]}>{item.name}</Text>
                            <Text style={[styles.itemPrice, { color: theme.icon }]}>{item.price} Flora</Text>
                        </View>
                        <TouchableOpacity
                            style={[
                                styles.buyButton,
                                { 
                                    backgroundColor: flora >= item.price ? theme.primary : theme.border,
                                    opacity: (item.type !== 'water' && processingItems[item.id]) ? 0.6 : 1
                                }
                            ]}
                            onPress={() => handleBuy(item)}
                            disabled={flora < item.price || (item.type !== 'water' && !!processingItems[item.id])} // Su için engellemeyi kaldırıyoruz (disabled false)
                        >
                            <Store size={20} color="#000" />
                            <Text style={styles.buyButtonText}>{(item.type !== 'water' && processingItems[item.id]) ? 'Alınıyor...' : 'Al'}</Text>
                        </TouchableOpacity>
                    </View>
                ))}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        padding: 20,
        borderBottomWidth: 1,
        alignItems: 'center',
    },
    title: {
        fontSize: 22,
        fontWeight: 'bold',
        marginBottom: 10,
    },
    pointsBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 215, 0, 0.2)',
        paddingHorizontal: 15,
        paddingVertical: 8,
        borderRadius: 20,
    },
    pointsText: {
        fontSize: 20,
        fontWeight: 'bold',
    },
    listContainer: {
        padding: 15,
    },
    itemCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 15,
        marginBottom: 15,
        borderRadius: 16,
        borderWidth: 1,
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
    },
    iconContainer: {
        padding: 15,
        borderRadius: 12,
        marginRight: 15,
        width: 80,
        height: 80,
        justifyContent: 'center',
        alignItems: 'center',
    },
    imageIcon: {
        width: 60,
        height: 60,
    },
    itemInfo: {
        flex: 1,
    },
    itemName: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 5,
    },
    itemPrice: {
        fontSize: 16,
        fontWeight: '600',
    },
    buyButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderRadius: 12,
        gap: 5,
    },
    buyButtonText: {
        fontWeight: 'bold',
        color: '#000',
        fontSize: 16,
    }
});
