import React from 'react';
import { StyleSheet, View, TouchableOpacity, Image, FlatList, ActivityIndicator } from 'react-native';
import { Users, Check, Trash2 } from 'lucide-react-native';
import { AppText } from '@/components/AppText';
import { useIncomingRequests } from '@/hooks/useIncomingRequests';
import { socialActions } from '@/services/socialActions';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export const IncomingRequests = () => {
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const { requests, loading } = useIncomingRequests();

    if (loading) {
        return <ActivityIndicator size="small" color={theme.primary} style={{ marginVertical: 20 }} />;
    }

    if (requests.length === 0) {
        return null; // Bekleyen istek yoksa hiçbir şey gösterme
    }

    const renderItem = ({ item }: { item: any }) => (
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {/* Profil Fotoğrafı */}
            <View style={[styles.avatarContainer, { backgroundColor: theme.background, borderColor: theme.secondary }]}>
                {item.senderData?.photoURL ? (
                    <Image source={{ uri: item.senderData.photoURL }} style={styles.avatar} />
                ) : (
                    <Users size={20} color={theme.icon} />
                )}
            </View>

            {/* Kullanıcı Bilgisi */}
            <View style={styles.info}>
                <AppText style={[styles.name, { color: theme.text }]}>
                    {item.senderData?.displayName || 'Yükleniyor...'}
                </AppText>
                <AppText style={[styles.subText, { color: theme.icon }]}>Arkadaşlık İsteği</AppText>
            </View>

            {/* Aksiyon Butonları */}
            <View style={styles.actions}>
                <TouchableOpacity 
                    style={[styles.btn, styles.acceptBtn, { backgroundColor: theme.secondary }]}
                    onPress={() => socialActions.acceptFriendRequest(item.id, item.senderId, item.receiverId)}
                >
                    <Check size={18} color="#FFF" />
                </TouchableOpacity>

                <TouchableOpacity 
                    style={[styles.btn, styles.rejectBtn, { backgroundColor: '#FEE2E2', borderColor: '#EF4444' }]}
                    onPress={() => socialActions.rejectFriendRequest(item.id)}
                >
                    <Trash2 size={18} color="#EF4444" />
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <View style={styles.container}>
            <AppText style={[styles.title, { color: theme.text }]}>Gelen İstekler ({requests.length})</AppText>
            <FlatList
                data={requests}
                keyExtractor={(item) => item.id}
                renderItem={renderItem}
                scrollEnabled={false} // Profile içindeki ScrollView ile çakışmaması için
                contentContainerStyle={styles.listContent}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginBottom: 20,
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 12,
        paddingHorizontal: 5,
    },
    listContent: {
        gap: 10,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        borderRadius: 16,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
        elevation: 2,
    },
    avatarContainer: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    avatar: {
        width: '100%',
        height: '100%',
    },
    info: {
        flex: 1,
        marginLeft: 12,
    },
    name: {
        fontSize: 16,
        fontWeight: '600',
    },
    subText: {
        fontSize: 12,
    },
    actions: {
        flexDirection: 'row',
        gap: 8,
    },
    btn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    acceptBtn: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 3,
        elevation: 2,
    },
    rejectBtn: {
        borderWidth: 1,
    }
});
