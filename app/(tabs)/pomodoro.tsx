import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, TouchableOpacity, TouchableWithoutFeedback, Keyboard, Alert, TextInput, Animated, Easing, Modal, FlatList, Image } from 'react-native';
import { Play, Pause, RotateCcw, Plus, Minus, XSquare, Users } from 'lucide-react-native';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useEconomyStore } from '@/store/useEconomyStore';
import { AppText } from '@/components/AppText';
import { useOnboardingTarget } from '@/hooks/useOnboardingTarget';
import { useSocialStore } from '@/store/useSocialStore';
import Svg, { Circle } from 'react-native-svg';
import { auth, db } from '@/firebaseConfig';
import { doc, updateDoc, collection, addDoc, serverTimestamp, increment } from 'firebase/firestore';
import { economyService } from '@/services/economyService';
import { Audio } from 'expo-av';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const darkenColor = (color: string, percent: number) => {
    let R = parseInt(color.substring(1, 3), 16);
    let G = parseInt(color.substring(3, 5), 16);
    let B = parseInt(color.substring(5, 7), 16);

    R = parseInt((R * (100 - percent) / 100).toString(), 10);
    G = parseInt((G * (100 - percent) / 100).toString(), 10);
    B = parseInt((B * (100 - percent) / 100).toString(), 10);

    R = (R < 255) ? R : 255;
    G = (G < 255) ? G : 255;
    B = (B < 255) ? B : 255;

    let RR = ((R.toString(16).length == 1) ? "0" + R.toString(16) : R.toString(16));
    let GG = ((G.toString(16).length == 1) ? "0" + G.toString(16) : G.toString(16));
    let BB = ((B.toString(16).length == 1) ? "0" + B.toString(16) : B.toString(16));

    return "#" + RR + GG + BB;
};

export default function PomodoroScreen() {
    const timerRef = useOnboardingTarget('onboarding-pomodoro-timer');
    const inviteRef = useOnboardingTarget('onboarding-pomodoro-invite');

    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];

    const [selectedMinutesString, setSelectedMinutesString] = useState('25');
    const selectedMinutes = parseInt(selectedMinutesString, 10) || 1;
    const [timeLeft, setTimeLeft] = useState(selectedMinutes * 60);
    const [isActive, setIsActive] = useState(false);

    // Animation refs
    const animatedProgress = useRef(new Animated.Value(1)).current;

    // 1 Dakika = 1 Flora hesaplaması
    // 40 dk üzerinde hedef ise bitince ekstra +5 bonus eklenecek (Kazanım anında)
    const elapsedMinutes = Math.floor((selectedMinutes * 60 - timeLeft) / 60);
    const potentialFullReward = selectedMinutes + (selectedMinutes >= 40 ? 5 : 0);

    const activeRoomId = useSocialStore(state => state.activeRoomId);
    
    // --- SOCIAL POMODORO HOOKS ---
    const activePomodoroSession = useSocialStore(state => state.activePomodoroSession);
    const sendPomodoroRequest = useSocialStore(state => state.sendPomodoroRequest);
    const endPomodoroSession = useSocialStore(state => state.endPomodoroSession);
    const stopPomodoroSession = useSocialStore(state => state.stopPomodoroSession);
    const sessionStoppedByPartner = useSocialStore(state => state.sessionStoppedByPartner);
    const clearPartnerStop = useSocialStore(state => state.clearPartnerStop);
    const friends = useSocialStore(state => state.friends);
    const [isFriendModalVisible, setIsFriendModalVisible] = useState(false);

    // --- Two separate sound refs ---
    const stopSoundRef = useRef<Audio.Sound | null>(null);     // pomodoro_durdurma.mp3
    const completeSoundRef = useRef<Audio.Sound | null>(null); // pomodoro_bitis.mp3

    // Load both sounds on mount
    useEffect(() => {
        const loadSounds = async () => {
            try {
                await Audio.setAudioModeAsync({
                    playsInSilentModeIOS: true,
                    staysActiveInBackground: false,
                    shouldDuckAndroid: true,
                });
            } catch (e) {
                console.error('[Audio] setAudioModeAsync failed:', e);
            }

            // Load stop sound
            try {
                const { sound: stopSound } = await Audio.Sound.createAsync(
                    require('@/assets/sounds/pomodoro_durdurma.mp3'),
                    { shouldPlay: false }
                );
                stopSoundRef.current = stopSound;
                console.log('[Audio] pomodoro_durdurma.mp3 loaded successfully');
            } catch (e: any) {
                console.error('[Audio] Failed to load pomodoro_durdurma.mp3:', e?.message ?? e);
            }

            // Load complete sound
            try {
                const { sound: completeSound } = await Audio.Sound.createAsync(
                    require('@/assets/sounds/pomodoro_bitis.mp3'),
                    { shouldPlay: false }
                );
                completeSoundRef.current = completeSound;
                console.log('[Audio] pomodoro_bitis.mp3 loaded successfully');
            } catch (e: any) {
                console.error('[Audio] Failed to load pomodoro_bitis.mp3:', e?.message ?? e);
            }
        };
        loadSounds();
        return () => {
            stopSoundRef.current?.unloadAsync().catch(e => console.error('[Audio] unload stopSound error:', e));
            completeSoundRef.current?.unloadAsync().catch(e => console.error('[Audio] unload completeSound error:', e));
        };
    }, []);

    // Helper: play stop sound with full error info
    const playStopSound = async () => {
        const sound = stopSoundRef.current;
        if (!sound) {
            console.warn('[Audio] playStopSound: sound not loaded yet');
            return;
        }
        try {
            const status = await sound.getStatusAsync();
            if (!status.isLoaded) {
                console.warn('[Audio] playStopSound: sound is not in loaded state', status);
                return;
            }
            await sound.replayAsync();
            console.log('[Audio] playStopSound: played successfully');
        } catch (e: any) {
            console.error('[Audio] playStopSound error:', e?.message ?? e);
        }
    };

    // Helper: play complete sound with full error info
    const playCompleteSound = async () => {
        const sound = completeSoundRef.current;
        if (!sound) {
            console.warn('[Audio] playCompleteSound: sound not loaded yet');
            return;
        }
        try {
            const status = await sound.getStatusAsync();
            if (!status.isLoaded) {
                console.warn('[Audio] playCompleteSound: sound is not in loaded state', status);
                return;
            }
            await sound.replayAsync();
            console.log('[Audio] playCompleteSound: played successfully');
        } catch (e: any) {
            console.error('[Audio] playCompleteSound error:', e?.message ?? e);
        }
    };

    // Detect when PARTNER manually stops the session
    useEffect(() => {
        if (sessionStoppedByPartner) {
            setIsActive(false);
            setTimeLeft(selectedMinutes * 60);
            animatedProgress.setValue(1);
            playStopSound();
            Alert.alert(
                '⏹ Oturum Durduruldu',
                'Arkadaşınız çalışmayı manuel olarak durdurdu. Oturum sonlandırıldı.'
            );
            clearPartnerStop();
        }
    }, [sessionStoppedByPartner]);

    // Auto-start when session arrives and it has a startTime
    useEffect(() => {
        if (activePomodoroSession?.startTime && !isActive) {
            setSelectedMinutesString(activePomodoroSession.duration.toString());
            setIsActive(true);
        }
    }, [activePomodoroSession]);

    useEffect(() => {
        if (!activeRoomId) return;
        const user = auth.currentUser;
        if (!user) return;

        try {
            updateDoc(doc(db, 'rooms', activeRoomId, 'members', user.uid), {
                isFocusing: isActive
            }).catch(e => console.error("Error setting isFocusing:", e));
        } catch (e) {
            console.error("isFocusing hatasi:", e);
        }
    }, [isActive, activeRoomId]);

    useEffect(() => {
        let interval: ReturnType<typeof setInterval>;

        if (isActive && timeLeft > 0) {
            interval = setInterval(() => {
                if (activePomodoroSession?.startTime) {
                    const startMs = new Date(activePomodoroSession.startTime).getTime();
                    const calculateTimeLeft = activePomodoroSession.duration * 60 - Math.floor((Date.now() - startMs) / 1000);
                    setTimeLeft(calculateTimeLeft > 0 ? calculateTimeLeft : 0);
                } else {
                    setTimeLeft((prev) => prev - 1);
                }
            }, 1000);

            const duration = activePomodoroSession ? activePomodoroSession.duration : selectedMinutes;
            Animated.timing(animatedProgress, {
                toValue: (timeLeft - 1) / (duration * 60),
                duration: 1000,
                easing: Easing.linear,
                useNativeDriver: true,
            }).start();

        } else if (isActive && timeLeft === 0) {
            // ---- NATURAL COMPLETION ----
            setIsActive(false);

            const savePomodoroToFirebase = async () => {
                const user = auth.currentUser;
                if (user) {
                    try {
                        const earned = activePomodoroSession ? 
                                       activePomodoroSession.duration + (activePomodoroSession.duration >= 40 ? 5 : 0) : 
                                       potentialFullReward;
                        await economyService.addFlora(user.uid, earned);

                        const userRef = doc(db, 'users', user.uid);
                        await updateDoc(userRef, {
                            totalFocusTime: increment(activePomodoroSession ? activePomodoroSession.duration : selectedMinutes)
                        });

                        const pomodorosRef = collection(db, 'users', user.uid, 'pomodoros');
                        await addDoc(pomodorosRef, {
                            duration: activePomodoroSession ? activePomodoroSession.duration : selectedMinutes,
                            earnedFlora: earned,
                            completedAt: serverTimestamp(),
                            status: 'completed'
                        });
                    } catch (error) {
                        console.error("Firebase'e seans kaydedilirken hata oluştu:", error);
                    }
                }
            };

            savePomodoroToFirebase();

            // Play completion sound
            playCompleteSound();

            if (activePomodoroSession) {
                endPomodoroSession(activePomodoroSession.id);
            }

            Alert.alert(
                "Tebrikler! 🎉",
                `Çalışma başarıyla tamamlandı! Şimdi tohum alabilir veya bitkilerini sulayabilirsin!`
            );
            setTimeLeft(selectedMinutes * 60);
            animatedProgress.setValue(1);
        }

        return () => clearInterval(interval);
    }, [isActive, timeLeft, potentialFullReward, selectedMinutes, animatedProgress, activePomodoroSession]);

    // Pause button: plays durdurma sound only when going active → paused
    const handlePause = async () => {
        const willPause = isActive; // currently running, about to pause
        setIsActive(prev => !prev);
        if (willPause) {
            await playStopSound();
        }
    };

    const resetTimer = () => {
        setIsActive(false);
        setTimeLeft(selectedMinutes * 60);
        animatedProgress.setValue(1);
    };

    const handleCancel = () => {
        setIsActive(false); // Zamanlayıcıyı duraklat

        const title = "İptal Et";
        const message = selectedMinutes >= 40 
            ? `Şu an ${elapsedMinutes} flora kazandınız. Eğer hedeflediğiniz pomodoroyu tamamlarsanız +5 flora daha kazanacaksınız. İptal etmek istiyor musunuz?`
            : `Şu an ${elapsedMinutes} flora kazandınız. İptal etmek istiyor musunuz?`;

        Alert.alert(
            title,
            message,
            [
                { 
                    text: "Hayır", 
                    style: "cancel",
                    onPress: () => setIsActive(true) // Kaldığı yerden devam
                },
                { 
                    text: "Evet", 
                    style: "destructive",
                    onPress: async () => {
                        const user = auth.currentUser;
                        if (user && elapsedMinutes > 0) {
                             try {
                                 await economyService.addFlora(user.uid, elapsedMinutes);
                                 
                                 const userRef = doc(db, 'users', user.uid);
                                 await updateDoc(userRef, {
                                     totalFocusTime: increment(elapsedMinutes)
                                 });
                             } catch (error) {
                                  console.error("Iptal sirasinda Flora eklenirken hata: ", error);
                             }
                        }
                        // NO sound on cancel — only reset + notify partner
                        resetTimer();
                        if (activePomodoroSession) {
                            // stopPomodoroSession sets status='stopped' so PARTNER gets the stop sound
                            await stopPomodoroSession(activePomodoroSession.id);
                        }
                    }
                }
            ]
        );
    };

    const handleInviteFriend = () => {
        if (selectedMinutes <= 0 || isNaN(selectedMinutes)) {
            Alert.alert("Hata", "Lütfen geçerli bir süre seçin.");
            return;
        }
        setIsFriendModalVisible(true);
    };

    const handleSendRequest = async (friendId: string) => {
        const success = await sendPomodoroRequest(friendId, selectedMinutes);
        if (success) {
            Alert.alert("Başarılı", "İstek gönderildi! Arkadaşınızın onaylaması bekleniyor.");
            setIsFriendModalVisible(false);
        } else {
            Alert.alert("Hata", "İstek gönderilemedi.");
        }
    };

    const handleMinutesChange = (text: string) => {
        if (isActive) return;
        const cleaned = text.replace(/[^0-9]/g, '');
        let val = parseInt(cleaned, 10);
        if (isNaN(val)) val = 0;
        if (val > 180) val = 180;
        setSelectedMinutesString(val.toString());
        setTimeLeft((val || 1) * 60);
        animatedProgress.setValue(1);
    };

    const adjustTime = (amount: number) => {
        if (isActive) return;
        let newMinutes = selectedMinutes + amount;
        if (newMinutes < 1) newMinutes = 1;
        if (newMinutes > 180) newMinutes = 180;
        setSelectedMinutesString(newMinutes.toString());
        setTimeLeft(newMinutes * 60);
        animatedProgress.setValue(1);
    };

    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;

    const formatTime = (time: number) => (time < 10 ? `0${time}` : time);

    const size = 250;
    const strokeWidth = 15;
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;

    const strokeDashoffset = animatedProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [circumference, 0],
    });

    const activeColor = darkenColor(theme.accent || '#4FA7FF', 30);

    return (
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={[styles.container, { backgroundColor: theme.background }]}>
            <AppText style={[styles.title, { color: theme.text }]}>Birlikte Odaklanalım</AppText>

            <View style={styles.timerWrapper}>
                <Svg width={size} height={size}>
                    {/* Background Circle */}
                    <Circle
                        stroke={theme.card}
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        strokeWidth={strokeWidth}
                        fill="none"
                    />
                    {/* Progress Circle */}
                    <AnimatedCircle
                        stroke={activeColor}
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        strokeWidth={strokeWidth}
                        fill="none"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        strokeLinecap="round"
                        transform={`rotate(-90 ${size / 2} ${size / 2})`}
                    />
                </Svg>

                <View style={styles.timerTextContainer}>
                    <AppText style={[styles.timerText, { color: theme.text }]}>
                        {formatTime(minutes)}:{formatTime(seconds)}
                    </AppText>
                </View>
            </View>

            {!isActive && (
                <View ref={timerRef} style={styles.timeAdjustRow}>
                    <TouchableOpacity onPress={() => adjustTime(-5)} style={[styles.adjustBtn, { backgroundColor: theme.card }]}>
                        <Minus color={theme.text} size={24} />
                    </TouchableOpacity>
                    <View style={styles.inputContainer}>
                        <TextInput
                            style={[styles.adjustTimeInput, { color: theme.text }]}
                            keyboardType="numeric"
                            value={selectedMinutesString}
                            onChangeText={handleMinutesChange}
                            maxLength={3}
                            textAlign="center"
                        />
                        <AppText style={[styles.minutesLabel, { color: theme.icon }]}>dk</AppText>
                    </View>
                    <TouchableOpacity onPress={() => adjustTime(5)} style={[styles.adjustBtn, { backgroundColor: theme.card }]}>
                        <Plus color={theme.text} size={24} />
                    </TouchableOpacity>
                </View>
            )}

            {/* Friend Invite Button */}
            {!isActive && (
                <TouchableOpacity ref={inviteRef} style={[styles.inviteButton, { backgroundColor: theme.border }]} onPress={handleInviteFriend}>
                    <Users size={20} color={theme.text} style={{ marginRight: 8 }} />
                    <AppText style={[styles.inviteText, { color: theme.text }]}>Arkadaşınla Çalış</AppText>
                </TouchableOpacity>
            )}

            <View style={styles.controlsRow}>
                {isActive && (
                     <TouchableOpacity
                         style={[styles.controlButton, { backgroundColor: '#FF4C4C' }]} // Kırmızımtırak iptal tonu
                         onPress={handleCancel}
                     >
                         <XSquare size={32} color="#FFF" />
                     </TouchableOpacity>
                )}

                <TouchableOpacity
                    style={[styles.controlButton, { backgroundColor: isActive ? theme.border : theme.primary }]}
                    onPress={handlePause}
                >
                    {isActive ? <Pause size={32} color="#000" /> : <Play size={32} color="#000" />}
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.controlButton, { backgroundColor: theme.border }]}
                    onPress={resetTimer}
                >
                    <RotateCcw size={32} color={theme.text} />
                </TouchableOpacity>
            </View>

            <AppText style={[styles.infoText, { color: theme.icon }]}>
                Odaklandığınız her dakika 1 flora kazandırır.
            </AppText>

            {/* Friends Modal */}
            <Modal animationType="slide" transparent={true} visible={isFriendModalVisible} onRequestClose={() => setIsFriendModalVisible(false)}>
                <TouchableOpacity 
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setIsFriendModalVisible(false)}
                >
                    <TouchableOpacity 
                        activeOpacity={1}
                        style={[styles.modalView, { backgroundColor: theme.card, borderColor: theme.border }]}
                        onPress={() => {}} 
                    >
                        <View style={styles.modalHeader}>
                            <AppText style={[styles.modalTitle, { color: theme.text }]}>Arkadaş Seç</AppText>
                            <TouchableOpacity onPress={() => setIsFriendModalVisible(false)}>
                                <XSquare size={24} color={theme.text} />
                            </TouchableOpacity>
                        </View>
                        
                        {friends.length === 0 ? (
                            <AppText style={{ color: theme.icon, textAlign: 'center', marginVertical: 20 }}>
                                Henüz ekli arkadaşın yok. Profilinden arkadaş ekleyebilirsin!
                            </AppText>
                        ) : (
                            <FlatList
                                data={friends}
                                keyExtractor={item => item.id}
                                renderItem={({ item }) => (
                                    <View style={[styles.friendItem, { borderBottomColor: theme.border }]}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            {item.avatarUrl ? (
                                                <Image source={{ uri: item.avatarUrl }} style={styles.friendAvatar} />
                                            ) : (
                                                <View style={[styles.friendAvatar, { backgroundColor: theme.border }]} />
                                            )}
                                            <AppText style={{ color: theme.text, marginLeft: 15, fontSize: 16 }}>{item.name}</AppText>
                                        </View>
                                        <TouchableOpacity 
                                            style={[styles.addBtn, { backgroundColor: theme.primary }]}
                                            onPress={() => handleSendRequest(item.id)}
                                        >
                                            <Plus size={18} color="#000" />
                                        </TouchableOpacity>
                                    </View>
                                )}
                            />
                        )}
                    </TouchableOpacity>
                </TouchableOpacity>
            </Modal>
        </View>
        </TouchableWithoutFeedback>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 40,
    },
    timerWrapper: {
        width: 250,
        height: 250,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 50,
    },
    timerTextContainer: {
        position: 'absolute',
        justifyContent: 'center',
        alignItems: 'center',
    },
    timerText: {
        fontSize: 56,
        fontWeight: 'bold',
    },
    controlsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 20,
        marginBottom: 40,
    },
    controlButton: {
        width: 80,
        height: 80,
        borderRadius: 40,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 3,
    },
    timeAdjustRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 15,
        marginBottom: 30,
    },
    adjustBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 2,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 80,
    },
    adjustTimeInput: {
        fontSize: 28,
        fontWeight: 'bold',
        padding: 0,
        margin: 0,
    },
    minutesLabel: {
        fontSize: 18,
        fontWeight: 'bold',
        marginLeft: 4,
        marginTop: 6,
    },
    infoText: {
        textAlign: 'center',
        fontSize: 16,
        paddingHorizontal: 20,
    },
    inviteButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 20,
        marginBottom: 30,
    },
    inviteText: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    modalOverlay: { 
        flex: 1, 
        backgroundColor: 'rgba(0,0,0,0.5)', 
        justifyContent: 'flex-end'
    },
    modalView: { 
        width: '100%', 
        height: '60%',
        borderTopLeftRadius: 20, 
        borderTopRightRadius: 20,
        padding: 20, 
        borderWidth: 1, 
        borderBottomWidth: 0,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    modalTitle: { 
        fontSize: 18, 
        fontWeight: 'bold' 
    },
    friendItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 15,
        borderBottomWidth: 1,
    },
    friendAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
    },
    addBtn: {
        padding: 8,
        borderRadius: 12,
    }
});
