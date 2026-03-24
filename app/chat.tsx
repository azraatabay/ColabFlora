import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, TouchableOpacity, FlatList, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator, Image } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { ChevronLeft, SendHorizontal, Users } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { AppText } from '@/components/AppText';
import { socialService } from '@/services/socialService';
import { auth, db } from '@/firebaseConfig';
import { doc, getDoc } from 'firebase/firestore';

interface Message {
    id: string;
    senderId: string;
    text: string;
    timestamp: any;
}

export default function ChatScreen() {
    const { uid } = useLocalSearchParams();
    const otherUid = typeof uid === 'string' ? uid : '';
    
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];
    const router = useRouter();
    
    const [messages, setMessages] = useState<Message[]>([]);
    const [inputText, setInputText] = useState('');
    const [loading, setLoading] = useState(true);
    const [otherUser, setOtherUser] = useState<{ username: string; profileImageUrl: string | null } | null>(null);
    
    const flatListRef = useRef<FlatList>(null);

    useEffect(() => {
        if (!otherUid) return;

        // Fetch other user info
        const fetchOtherUser = async () => {
            const userDoc = await getDoc(doc(db, 'users', otherUid));
            if (userDoc.exists()) {
                setOtherUser({
                    username: userDoc.data().username || 'Kullanıcı',
                    profileImageUrl: userDoc.data().profileImageUrl || null
                });
            }
        };
        fetchOtherUser();

        // Listen to messages
        const unsubscribe = socialService.listenToMessages(otherUid, (msgs) => {
            setMessages(msgs);
            setLoading(false);
            
            // Mark chat as read since the user is in the chat screen viewing messages
            socialService.markChatAsRead(otherUid).catch(console.error);
        });

        return () => unsubscribe();
    }, [otherUid]);

    const handleSendMessage = async () => {
        if (!inputText.trim() || !otherUid) return;
        
        const text = inputText.trim();
        setInputText('');
        
        try {
            await socialService.sendMessage(otherUid, text);
        } catch (error) {
            console.error('Error sending message:', error);
        }
    };

    const renderMessage = ({ item }: { item: Message }) => {
        const isMe = item.senderId === auth.currentUser?.uid;
        
        return (
            <View style={[
                styles.messageWrapper,
                isMe ? styles.myMessageWrapper : styles.theirMessageWrapper
            ]}>
                <View style={[
                    styles.messageBubble,
                    isMe ? 
                        { backgroundColor: theme.primary, borderBottomRightRadius: 4 } : 
                        { backgroundColor: theme.card, borderBottomLeftRadius: 4, borderColor: theme.border, borderWidth: 1 }
                ]}>
                    <AppText style={[
                        styles.messageText,
                        { color: isMe ? '#000' : theme.text }
                    ]}>
                        {item.text}
                    </AppText>
                </View>
            </View>
        );
    };

    if (loading) {
        return (
            <View style={[styles.container, { backgroundColor: theme.background, justifyContent: 'center' }]}>
                <ActivityIndicator size="large" color={theme.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <KeyboardAvoidingView 
                style={[styles.container, { backgroundColor: theme.background }]}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
            >
                <View style={[styles.header, { borderBottomColor: theme.border, backgroundColor: theme.card }]}>
                <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
                    <ChevronLeft size={28} color={theme.text} />
                </TouchableOpacity>
                <View style={styles.headerInfo}>
                    <View style={[styles.avatarSmall, { backgroundColor: theme.background }]}>
                        {otherUser?.profileImageUrl ? (
                            <Image source={{ uri: otherUser.profileImageUrl }} style={styles.avatarImg} />
                        ) : (
                            <Users size={16} color={theme.icon} />
                        )}
                    </View>
                    <AppText style={[styles.headerTitle, { color: theme.text }]}>
                        @{otherUser?.username || 'Yükleniyor...'}
                    </AppText>
                </View>
                <View style={{ width: 44 }} />
            </View>

            <FlatList
                ref={flatListRef}
                data={messages}
                keyExtractor={(item) => item.id}
                renderItem={renderMessage}
                contentContainerStyle={styles.listContent}
                onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
                onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
            />

            <View style={[styles.inputContainer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
                <TextInput
                    style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
                    placeholder="Mesaj yazın..."
                    placeholderTextColor={theme.icon}
                    value={inputText}
                    onChangeText={setInputText}
                    multiline
                />
                <TouchableOpacity 
                    style={[styles.sendButton, { backgroundColor: theme.primary }]}
                    onPress={handleSendMessage}
                    disabled={!inputText.trim()}
                >
                    <SendHorizontal size={20} color="#000" />
                </TouchableOpacity>
            </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
    },
    backButton: { padding: 8, marginLeft: -8 },
    headerInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
    avatarSmall: { width: 32, height: 32, borderRadius: 16, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
    avatarImg: { width: '100%', height: '100%' },
    headerTitle: { fontSize: 18, fontWeight: 'bold' },
    listContent: { padding: 16, paddingBottom: 32 },
    messageWrapper: { marginBottom: 12, maxWidth: '80%' },
    myMessageWrapper: { alignSelf: 'flex-end' },
    theirMessageWrapper: { alignSelf: 'flex-start' },
    messageBubble: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 18,
    },
    messageText: { fontSize: 16, lineHeight: 22 },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        gap: 12,
        paddingBottom: Platform.OS === 'ios' ? 34 : 12,
    },
    input: {
        flex: 1,
        borderRadius: 24,
        paddingHorizontal: 16,
        paddingVertical: 8,
        paddingTop: 8,
        maxHeight: 100,
        fontSize: 16,
        borderWidth: 1,
    },
    sendButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    }
});
