import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, TouchableOpacity, ScrollView, Modal, Alert, Dimensions, ImageBackground, Platform } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { Droplets, Flower2, Archive, Store, Trash2 } from 'lucide-react-native';
import { Colors } from '@/constants/theme';
import { useEconomyStore, PlantedFlower } from '@/store/useEconomyStore';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/AppText';
import { useOnboardingTarget } from '@/hooks/useOnboardingTarget';
import { auth } from '@/firebaseConfig';

const GARDEN_BG = require('@/assets/images/bahce_zemin.png');

const { width, height } = Dimensions.get('window');

const MAX_LEVEL = 5;

const SEED_NAMES: Record<string, string> = {
    tulip: 'Lale',
    rose: 'Gül',
    daffodil: 'Nergis',
    hyacinth: 'Sümbül',
    cactus: 'Kaktüs',
    daisy: 'Papatya',
    mushroom: 'Mantar'
};

const FLOWER_COLORS: Record<string, string> = {
    tulip: '#FF69B4', // Hot Pink
    rose: '#FF0000', // Red
    daffodil: '#FFD700', // Gold
    hyacinth: '#8A2BE2', // BlueViolet
    cactus: '#32CD32', // LimeGreen
    daisy: '#FFFFFF', // White
    mushroom: '#FF4500' // OrangeRed
};

const SEED_PRICES: Record<string, number> = {
    // Common
    tulip: 30,
    daffodil: 40,
    daisy: 50,
    
    // Rare
    mushroom: 150,
    rose: 200,

    // Legendary
    hyacinth: 400,
    cactus: 500
};

const PLANT_IMAGES: Record<string, Record<number, any>> = {
    tulip: {
        1: require('../../assets/images/Lale_1.png'),
        2: require('../../assets/images/Lale_2.png'),
        3: require('../../assets/images/Lale_3.png'),
        4: require('../../assets/images/Lale_4.png'),
        5: require('../../assets/images/Lale_5.png'),
        6: require('../../assets/images/Lale_5.png'),
    },
    rose: {
        1: require('../../assets/images/gül_1.png'),
        2: require('../../assets/images/gül_2.png'),
        3: require('../../assets/images/gül_3.png'),
        4: require('../../assets/images/gül_4.png'),
        5: require('../../assets/images/gül_5.png'),
        6: require('../../assets/images/gül_5.png'),
    },
    daffodil: {
        1: require('../../assets/images/Nergis_1.png'),
        2: require('../../assets/images/Nergis_2.png'),
        3: require('../../assets/images/Nergis_3.png'),
        4: require('../../assets/images/Nergis_4.png'),
        5: require('../../assets/images/Nergis_5.png'),
        6: require('../../assets/images/Nergis_5.png'),
    },
    hyacinth: {
        1: require('../../assets/images/Sümbül_1.png'),
        2: require('../../assets/images/Sümbül_2.png'),
        3: require('../../assets/images/Sümbül_3.png'),
        4: require('../../assets/images/Sümbül_4.png'),
        5: require('../../assets/images/Sümbül_5.png'),
        6: require('../../assets/images/Sümbül_5.png'),
    },
    cactus: {
        1: require('../../assets/images/Kaktüs_1.png'),
        2: require('../../assets/images/Kaktüs_2.png'),
        3: require('../../assets/images/Kaktüs_3.png'),
        4: require('../../assets/images/Kaktüs_4.png'),
        5: require('../../assets/images/Kaktüs_5.png'),
        6: require('../../assets/images/Kaktüs_5.png'),
    },
    daisy: {
        1: require('../../assets/images/Papatya_1.png'),
        2: require('../../assets/images/Papatya_2.png'),
        3: require('../../assets/images/Papatya_3.png'),
        4: require('../../assets/images/Papatya_4.png'),
        5: require('../../assets/images/Papatya_5.png'),
        6: require('../../assets/images/Papatya_5.png'),
    },
    mushroom: {
        1: require('../../assets/images/Mantar_1.png'),
        2: require('../../assets/images/Mantar_2.png'),
        3: require('../../assets/images/Mantar_3.png'),
        4: require('../../assets/images/Mantar_4.png'),
        5: require('../../assets/images/Mantar_5.png'),
        6: require('../../assets/images/Mantar_5.png'),
    }
};

const renderFlowerImage = (flower: PlantedFlower) => {
    // Stage cannot exceed MAX_LEVEL
    const stage = Math.min(Math.max(1, flower.growthStage), MAX_LEVEL);
    const plantImagesObj = PLANT_IMAGES[flower.type];

    if (!plantImagesObj || !plantImagesObj[stage]) {
        return (
            <View style={{ width: 150, height: 200, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.1)' }}>
                <AppText>Görsel Yok</AppText>
            </View>
        );
    }

    return (
        <Image
            source={plantImagesObj[stage]}
            style={{ width: 150, height: 200 }}
            contentFit="contain"
            transition={300}
        />
    );
};

export default function GardenScreen() {
    const marketRef = useOnboardingTarget('onboarding-market-btn');
    const seedsRef = useOnboardingTarget('onboarding-seeds-btn');
    const gardenAreaRef = useOnboardingTarget('onboarding-garden-area');

    // Bahçe ekranı her zaman kendi renk paletini korusun diye sabit light tema ayarlandı.
    const theme = Colors.light;
    const router = useRouter();

    const { flora, water, plantedFlowers, ownedSeeds, plantFromInventory, sellSeedFromInventory, waterFlower, uprootFlower } = useEconomyStore();
    const [modalVisible, setModalVisible] = useState(false);
    const pendingWaterings = useRef<Record<string, { amount: number, timer: any }>>({});

    useEffect(() => {
        Image.prefetch(GARDEN_BG);
    }, []);

    useEffect(() => {
        return () => {
            // Unmount olduğunda bekleyen tüm işlemleri anında backend'e yolla
            const entries = Object.entries(pendingWaterings.current);
            entries.forEach(([flowerId, data]) => {
                clearTimeout(data.timer);
                const user = auth.currentUser;
                if (user && data.amount > 0) {
                    waterFlower(user.uid, flowerId, data.amount).then(res => {
                        if (res && res.newBadge) {
                            Alert.alert("🎉 Yeni Rozet Açıldı!", `Tebrikler! Yeni bir rozet kazandınız. Profilinizden kontrol edebilirsiniz!`);
                        }
                    });
                }
            });
        };
    }, []);

    const handleWater = (flower: PlantedFlower) => {
        const user = auth.currentUser;
        if (!user) {
            Alert.alert("Hata", "Lütfen önce giriş yapın.");
            return;
        }

        const isMaxedOut = flower.growthStage >= MAX_LEVEL && flower.currentExp >= (flower.requiredExp || 1);
        if (isMaxedOut) {
            return;
        }

        if (water <= 0) {
            Alert.alert("Su Bitti!", "Marketten flora ile su alman gerekiyor.");
            return;
        }
        
        // Optimistic UI: State'i anında güncelleyerek tıklandığı an tepki ver
        const willMaxOut = flower.growthStage === MAX_LEVEL && (flower.currentExp + 1) >= (flower.requiredExp || 1);
        
        useEconomyStore.setState(state => {
            const newWater = state.water - 1;
            const newFlowers = state.plantedFlowers.map(f => {
                if (f.id === flower.id) {
                    let newExp = f.currentExp + 1;
                    let newStage = f.growthStage;
                    let newCurrentLevel = f.currentLevel;
                    if (newExp >= (f.requiredExp || 1) && f.growthStage < MAX_LEVEL) {
                        newExp = 0;
                        newStage += 1;
                        newCurrentLevel = (newCurrentLevel || f.growthStage) + 1;
                    }
                    return { ...f, currentExp: newExp, growthStage: newStage, currentLevel: newCurrentLevel };
                }
                return f;
            });
            return { water: newWater, plantedFlowers: newFlowers };
        });

        if (willMaxOut) {
            Alert.alert("Çiçek Büyüdü! 🌸", "Tebrikler, çiçeğin maksimum seviyeye ulaştı!");
        }

        // Debounce (Biriktirerek gönderme)
        const currentPending = pendingWaterings.current[flower.id] || { amount: 0, timer: null };
        
        if (currentPending.timer) {
            clearTimeout(currentPending.timer);
        }

        const newAmount = currentPending.amount + 1;

        const newTimer = setTimeout(async () => {
            const amountToSend = pendingWaterings.current[flower.id]?.amount || 0;
            delete pendingWaterings.current[flower.id];

            if (amountToSend > 0) {
                try {
                    const result = await waterFlower(user.uid, flower.id, amountToSend);
                    if (!result || !result.success) {
                        throw new Error("Sulama başarısız");
                    }
                    if (result.newBadge) {
                        Alert.alert("🎉 Yeni Rozet Açıldı!", `Tebrikler! ${SEED_NAMES[flower.type] || flower.type} çiçeklerini 5. Seviyeye ulaştırarak yeni bir rozet kazandınız!`);
                    }
                } catch (error) {
                    Alert.alert("Hata", "Sulama işlemi kaydedilemedi.");
                }
            }
        }, 800);

        pendingWaterings.current[flower.id] = { amount: newAmount, timer: newTimer };
    };

    const handleUproot = (flower: PlantedFlower) => {
        const user = auth.currentUser;
        if (!user) {
            Alert.alert("Hata", "Lütfen önce giriş yapın.");
            return;
        }

        Alert.alert(
            "Çiçeği Sök",
            "Bu çiçeği sökmek istediğine emin misin? Tohum ve ilerlemen geri gelmeyecek.",
            [
                { text: "İptal", style: "cancel" },
                {
                    text: "Sök",
                    style: "destructive",
                    onPress: async () => {
                        const success = await uprootFlower(user.uid, flower.id);
                        if (success) {
                            Alert.alert("Başarılı", "Çiçek söküldü ve yer açıldı.");
                        }
                    }
                }
            ]
        );
    };

    const getLevelProgress = (flower: PlantedFlower) => {
        const isMaxedOut = flower.growthStage >= MAX_LEVEL && flower.currentExp >= (flower.requiredExp || 1);
        if (isMaxedOut) return 100;
        const exp = flower.currentExp || 0;
        const req = flower.requiredExp || 2;
        return Math.min((exp / req) * 100, 100);
    };

    return (
        <View style={styles.container}>
            <StatusBar style="light" translucent backgroundColor="transparent" />
            {/* Arka Plan: Sabit Kalacak */}
            <Image
                source={GARDEN_BG}
                style={StyleSheet.absoluteFillObject}
                contentFit="cover"
                cachePolicy="memory-disk"
                priority="high"
                transition={0}
            />

            <View style={styles.contentOverlay}>
                <View style={styles.header}>
                    <View style={styles.waterBadge}>
                        <Droplets size={24} color="#4FA7FF" style={{ marginRight: 5 }} />
                        <AppText style={styles.waterBadgeText}>{water} Su</AppText>
                    </View>

                    <View style={{ gap: 10, alignItems: 'flex-end' }}>
                        <TouchableOpacity
                            ref={marketRef}
                            style={styles.inventoryButton}
                            onPress={() => router.push('/market')}
                        >
                            <Store size={24} color="#333" />
                            <AppText style={[styles.inventoryButtonText, { color: '#333' }]}>Market</AppText>
                        </TouchableOpacity>

                        <TouchableOpacity
                            ref={seedsRef}
                            style={styles.inventoryButton}
                            onPress={() => setModalVisible(true)}
                        >
                            <Archive size={24} color="#333" />
                            <AppText style={[styles.inventoryButtonText, { color: '#333' }]}>Tohumlarım</AppText>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Horizon Scrollable Area */}
                {/* YENİ: Tooltip maskesinin hızlı ve hatasız ölçmesi için hedeflediği sahte (hayalet) alan */}
                <View collapsable={false} ref={gardenAreaRef} style={{ position: 'absolute', bottom: 0, width: '100%', height: '60%' }} pointerEvents="none" />
                
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.gardenScrollContent}
                    style={styles.gardenScrollView}
                >
                    {plantedFlowers.map((flower) => (
                        <View key={flower.id} style={styles.flowerWrapper}>
                            <View style={styles.flowerContent}>
                                {renderFlowerImage(flower)}
                                <View style={styles.flowerInfoBox}>
                                    <AppText style={styles.flowerName}>{SEED_NAMES[flower.type] || flower.type}</AppText>

                                    <View style={styles.progressBar}>
                                        <View style={[styles.progressFill, { width: `${getLevelProgress(flower)}%` }]} />
                                    </View>

                                    {(() => {
                                        const isMaxedOut = flower.growthStage >= MAX_LEVEL && flower.currentExp >= (flower.requiredExp || 1);
                                        return (
                                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', paddingHorizontal: 2 }}>
                                                <AppText style={[{flex: 1}, styles.levelText]} numberOfLines={1} adjustsFontSizeToFit>
                                                    {isMaxedOut ? `${MAX_LEVEL}. Seviye (Maksimum)` : `${Math.min(flower.growthStage, MAX_LEVEL)}. Seviye`}
                                                </AppText>
                                                {!isMaxedOut && (
                                                    <AppText style={styles.levelText}>
                                                        {`${flower.currentExp || 0} / ${flower.requiredExp || 2} Su`}
                                                    </AppText>
                                                )}
                                            </View>
                                        );
                                    })()}

                                    <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
                                        <TouchableOpacity
                                            style={[
                                                styles.waterButton,
                                                { 
                                                    backgroundColor: (flower.growthStage >= MAX_LEVEL && flower.currentExp >= (flower.requiredExp || 1)) ? '#ccc' : '#4FA7FF', 
                                                    flex: 1, 
                                                    paddingHorizontal: 8
                                                }
                                            ]}
                                            onPress={() => handleWater(flower)}
                                            disabled={(flower.growthStage >= MAX_LEVEL && flower.currentExp >= (flower.requiredExp || 1))}
                                        >
                                            <Droplets size={16} color="#fff" style={{ flexShrink: 0 }} />
                                            <AppText style={[styles.waterButtonText, { flexShrink: 1 }]} numberOfLines={1} adjustsFontSizeToFit>
                                                {(flower.growthStage >= MAX_LEVEL && flower.currentExp >= (flower.requiredExp || 1)) ? 'Büyüdü' : 'Sula'}
                                            </AppText>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            style={{ backgroundColor: '#EF4444', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 15, borderRadius: 15 }}
                                            onPress={() => handleUproot(flower)}
                                        >
                                            <Trash2 size={20} color="#fff" />
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            </View>
                        </View>
                    ))}

                    {/* Tohum Ek Placeholder */}
                    <TouchableOpacity
                        style={[styles.flowerWrapper, styles.placeholderWrapper]}
                        onPress={() => setModalVisible(true)}
                    >
                        <View style={[styles.placeholderContent, { backgroundColor: 'rgba(255,255,255,0.4)', borderColor: theme.border }]}>
                            <AppText style={styles.placeholderIconText}>+</AppText>
                        </View>
                    </TouchableOpacity>
                </ScrollView>
            </View>


            <Modal animationType="slide" transparent={true} visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalView, { backgroundColor: theme.card, borderColor: theme.border }]}>
                        <AppText style={[styles.modalTitle, { color: theme.text }]}>Tohum Çantası</AppText>

                        {ownedSeeds.length === 0 ? (
                            <AppText style={{ color: theme.icon, textAlign: 'center', marginVertical: 20 }}>
                                Envanterin boş. Marketten tohum alabilirsin.
                            </AppText>
                        ) : (
                            <ScrollView style={{ maxHeight: 300 }}>
                                {ownedSeeds.map((seed) => (
                                    <View
                                        key={seed.id}
                                        style={[styles.seedItem, { backgroundColor: theme.background, borderColor: theme.border }]}
                                    >
                                        <View style={styles.seedInfo}>
                                            <Flower2 size={24} color={FLOWER_COLORS[seed.type] || theme.accent} />
                                            <View>
                                                <AppText style={[styles.seedName, { color: theme.text }]}>{SEED_NAMES[seed.type] || seed.type}</AppText>
                                                <AppText style={{ color: theme.icon, fontSize: 13 }}>Adet: {seed.quantity}</AppText>
                                            </View>
                                        </View>
                                        <View style={{ flexDirection: 'row', gap: 10 }}>
                                            <TouchableOpacity
                                                style={{ backgroundColor: theme.primary, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 8 }}
                                                onPress={async () => {
                                                    const user = auth.currentUser;
                                                    if (!user) return;
                                                    
                                                    const success = await plantFromInventory(user.uid, seed.type);
                                                    if (success) {
                                                        Alert.alert("Ekim Başarılı!", "Tohum bahçeye ekildi.");
                                                        setModalVisible(false);
                                                    }
                                                }}
                                            >
                                                <AppText style={{ fontWeight: 'bold' }}>Ek</AppText>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={{ backgroundColor: '#EF4444', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 8 }}
                                                onPress={async () => {
                                                    const user = auth.currentUser;
                                                    if (!user) return;

                                                    const price = SEED_PRICES[seed.type] || 50;
                                                    const success = await sellSeedFromInventory(user.uid, seed.type, price);
                                                    if (success) {
                                                        Alert.alert("Satış Başarılı", `Tohum ${Math.floor(price / 2)} flora karşılığında satıldı.`);
                                                    }
                                                }}
                                            >
                                                <AppText style={{ color: '#fff', fontWeight: 'bold' }}>Sat</AppText>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                ))}
                            </ScrollView>
                        )}

                        <TouchableOpacity style={[styles.closeButton, { backgroundColor: theme.border }]} onPress={() => setModalVisible(false)}>
                            <AppText style={{ color: theme.text, fontWeight: 'bold' }}>Kapat</AppText>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#5a8a4a' },
    contentOverlay: { flex: 1, position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
    header: { paddingHorizontal: 20, paddingTop: Platform.OS === 'ios' ? 55 : 45, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    waterBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.6)', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20, elevation: 2 },
    waterBadgeText: { fontSize: 16, fontWeight: 'bold', color: '#333' },
    inventoryButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.6)', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20, elevation: 2, gap: 8 },
    inventoryButtonText: { fontSize: 16, fontWeight: 'bold' },
    gardenScrollView: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: height * 0.6, // Kaplayacağı alan yüksekliği; ayarlanabilir
    },
    gardenScrollContent: {
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'flex-end', // Alttan hizala
        paddingBottom: 40, // Toprağa oturtmak için alt boşluk
    },
    flowerWrapper: {
        marginHorizontal: 10,
        height: '100%',
        justifyContent: 'flex-end',
    },
    flowerContent: {
        width: 160,
        alignItems: 'center',
    },
    flowerInfoBox: { backgroundColor: 'rgba(255,255,255,0.95)', padding: 10, borderRadius: 15, alignItems: 'center', width: '100%', elevation: 3, marginTop: -20 }, // marginTop ile resmi biraz içine alıp bütünleştirir
    flowerName: { fontSize: 16, fontWeight: 'bold', color: '#333', marginBottom: 5 },
    progressBar: { width: '100%', height: 8, backgroundColor: '#EEE', borderRadius: 4, overflow: 'hidden', marginBottom: 10 },
    progressFill: { height: '100%', backgroundColor: '#4FA7FF' },
    levelText: { fontSize: 13, fontWeight: 'bold', color: '#666', marginBottom: 10 },
    waterButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 15, borderRadius: 15, gap: 5, width: '100%' },
    waterButtonText: { color: '#fff', fontWeight: 'bold' },
    placeholderWrapper: { marginHorizontal: 20, height: '100%', justifyContent: 'flex-end', paddingBottom: 140 },
    placeholderContent: { width: 100, height: 100, borderRadius: 100, borderWidth: 2, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center', elevation: 2 },
    placeholderIconText: { fontSize: 40, fontWeight: '300', color: '#666' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    modalView: { width: '85%', borderRadius: 20, padding: 20, borderWidth: 1 },
    modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
    seedItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15, marginBottom: 10, borderRadius: 12, borderWidth: 1 },
    seedInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    seedName: { fontSize: 16, fontWeight: 'bold' },
    closeButton: { marginTop: 15, padding: 15, borderRadius: 12, alignItems: 'center' }
});
