import React, { useState, useCallback, useMemo } from 'react';
import { StyleSheet, View, TouchableOpacity, FlatList, TextInput, KeyboardAvoidingView, Platform, Image, ActivityIndicator, Alert } from 'react-native';
import { Heart, MessageCircle, Send, PlusCircle, Camera, X } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSocialStore, FeedPost } from '@/store/useSocialStore';
import { AppText } from '@/components/AppText';

// Memoized individual Post component for performance
const PostItem = React.memo(({ post, theme }: { post: FeedPost, theme: any }) => {
    const toggleLikePost = useSocialStore(state => state.toggleLikePost);
    const addCommentToPost = useSocialStore(state => state.addCommentToPost);
    const [commentText, setCommentText] = useState('');
    const [showComments, setShowComments] = useState(false);

    const handleLike = useCallback(() => {
        toggleLikePost(post.id);
    }, [post.id, toggleLikePost]);

    const handleComment = useCallback(() => {
        if (commentText.trim()) {
            addCommentToPost(post.id, commentText.trim());
            setCommentText('');
        }
    }, [post.id, commentText, addCommentToPost]);

    const timeString = useMemo(() => {
        const diff = Math.floor((Date.now() - post.timestamp) / 60000);
        if (diff < 60) return `${diff} dk önce`;
        if (diff < 1440) return `${Math.floor(diff / 60)} saat önce`;
        return `${Math.floor(diff / 1440)} gün önce`;
    }, [post.timestamp]);

    return (
        <View style={[styles.postContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {/* Header */}
            <View style={styles.postHeader}>
                <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
                    <AppText style={styles.avatarText}>{post.userName.charAt(0)}</AppText>
                </View>
                <View style={styles.headerTextContainer}>
                    <AppText style={[styles.userName, { color: theme.text }]}>{post.userName}</AppText>
                    <AppText style={[styles.timestamp, { color: theme.icon }]}>{timeString}</AppText>
                </View>
            </View>

            {/* Content */}
            <AppText style={[styles.postContent, { color: theme.text }]}>
                {post.content}
            </AppText>

            {/* Post Image */}
            {post.imageUri && (
                <Image source={{ uri: post.imageUri }} style={styles.postImage} resizeMode="cover" />
            )}

            {/* Template Badge (if any) */}
            {post.template !== 'none' && (
                <View style={[styles.templateBadge, { backgroundColor: theme.background }]}>
                    <AppText style={[styles.templateText, { color: theme.accent }]}>
                        {post.template === 'focus' ? '🎯 Odaklanma Başarısı' : '💧 Bahçe Sulama'}
                    </AppText>
                </View>
            )}

            {/* Actions */}
            <View style={styles.postActions}>
                <TouchableOpacity style={styles.actionButton} onPress={handleLike}>
                    <Heart size={24} color={post.isLiked ? '#E25555' : theme.icon} fill={post.isLiked ? '#E25555' : 'transparent'} />
                    <AppText style={[styles.actionText, { color: theme.text, fontWeight: post.isLiked ? 'bold' : 'normal' }]}>{post.likes}</AppText>
                </TouchableOpacity>

                <TouchableOpacity style={styles.actionButton} onPress={() => setShowComments(!showComments)}>
                    <MessageCircle size={24} color={theme.icon} />
                    <AppText style={[styles.actionText, { color: theme.text }]}>{post.comments.length}</AppText>
                </TouchableOpacity>
            </View>

            {/* Comments Section */}
            {showComments && (
                <View style={[styles.commentsSection, { borderTopColor: theme.border }]}>
                    {post.comments.map((c, idx) => (
                        <View key={idx} style={styles.commentRow}>
                            <AppText style={[styles.commentText, { color: theme.text }]}>
                                <AppText style={{ fontWeight: 'bold' }}>Kullanıcı: </AppText>
                                {c}
                            </AppText>
                        </View>
                    ))}

                    <View style={styles.commentInputRow}>
                        <TextInput
                            style={[styles.commentInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
                            placeholder="Yorum ekle..."
                            placeholderTextColor={theme.icon}
                            value={commentText}
                            onChangeText={setCommentText}
                        />
                        <TouchableOpacity style={[styles.sendButton, { backgroundColor: theme.primary }]} onPress={handleComment}>
                            <Send size={16} color="#000" />
                        </TouchableOpacity>
                    </View>
                </View>
            )}
        </View>
    );
});

export function SocialFeed() {
    const colorScheme = useColorScheme();
    const theme = Colors[colorScheme ?? 'light'];

    const feedPosts = useSocialStore(state => state.feedPosts);
    const addFeedPost = useSocialStore(state => state.addFeedPost);

    const [newPostText, setNewPostText] = useState('');
    const [showTemplates, setShowTemplates] = useState(false);
    const [selectedImageUri, setSelectedImageUri] = useState<string | null>(null);
    const [isPickingImage, setIsPickingImage] = useState(false);

    const handlePickImage = useCallback(async () => {
        setIsPickingImage(true);
        try {
            // Request permission
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('İzin Gerekli', 'Fotoğraf eklemek için galeri erişim izni vermeniz gerekiyor.');
                setIsPickingImage(false);
                return;
            }

            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [4, 3],
                quality: 0.6, // Optimize image size
            });

            if (!result.canceled && result.assets[0]) {
                setSelectedImageUri(result.assets[0].uri);
            }
        } catch (error) {
            Alert.alert('Hata', 'Fotoğraf seçilirken bir hata oluştu.');
        }
        setIsPickingImage(false);
    }, []);

    const handleCreatePost = useCallback((template: 'none' | 'focus' | 'water' = 'none', overrideText?: string) => {
        const textToPost = overrideText || newPostText;
        if (textToPost.trim() || selectedImageUri) {
            addFeedPost(textToPost.trim() || '📸', template, selectedImageUri || undefined);
            setNewPostText('');
            setSelectedImageUri(null);
            setShowTemplates(false);
        }
    }, [newPostText, selectedImageUri, addFeedPost]);

    const handleClearImage = useCallback(() => {
        setSelectedImageUri(null);
    }, []);

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={100}
        >
            {/* New Post Creator */}
            <View style={[styles.createPostContainer, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
                <View style={styles.createPostInputRow}>
                    <TextInput
                        style={[styles.createPostInput, { color: theme.text, backgroundColor: theme.background }]}
                        placeholder="Neler başarıyorsun?"
                        placeholderTextColor={theme.icon}
                        value={newPostText}
                        onChangeText={setNewPostText}
                        multiline
                    />
                    <TouchableOpacity style={[styles.postButton, { backgroundColor: theme.accent }]} onPress={() => handleCreatePost('none')}>
                        <AppText style={{ color: '#FFF', fontWeight: 'bold' }}>Paylaş</AppText>
                    </TouchableOpacity>
                </View>

                {/* Image Preview */}
                {selectedImageUri && (
                    <View style={styles.imagePreviewContainer}>
                        <Image source={{ uri: selectedImageUri }} style={styles.imagePreview} resizeMode="cover" />
                        <TouchableOpacity style={styles.removeImageBtn} onPress={handleClearImage}>
                            <X size={16} color="#FFF" />
                        </TouchableOpacity>
                    </View>
                )}

                {/* Bottom toolbar: photo button + template toggle */}
                <View style={styles.toolbarRow}>
                    <TouchableOpacity style={[styles.photoButton, { backgroundColor: `${theme.accent}18` }]} onPress={handlePickImage} disabled={isPickingImage}>
                        {isPickingImage ? (
                            <ActivityIndicator size="small" color={theme.accent} />
                        ) : (
                            <Camera size={20} color={theme.accent} />
                        )}
                        <AppText style={[styles.photoButtonText, { color: theme.accent }]}>Fotoğraf Ekle</AppText>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.templateToggle} onPress={() => setShowTemplates(!showTemplates)}>
                        <PlusCircle size={16} color={theme.icon} style={{ marginRight: 6 }} />
                        <AppText style={[styles.templateToggleText, { color: theme.icon }]}>Hazır Kalıp</AppText>
                    </TouchableOpacity>
                </View>

                {showTemplates && (
                    <View style={styles.templatesContainer}>
                        <TouchableOpacity
                            style={[styles.templateChip, { backgroundColor: theme.primary }]}
                            onPress={() => handleCreatePost('focus', 'Bugün harika bir odaklanma seansı tamamladım! Hedeflerime bir adım daha yaklaştım.')}
                        >
                            <AppText style={styles.templateChipText}>🎯 Odaklanma Zaferi</AppText>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.templateChip, { backgroundColor: theme.tint }]}
                            onPress={() => handleCreatePost('water', 'Ortak bahçemizi az önce suladım, kocaman çiçekler bizi bekliyor!')}
                        >
                            <AppText style={styles.templateChipText}>💧 Bahçe Sulama</AppText>
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            {/* Feed List */}
            <FlatList
                data={feedPosts}
                keyExtractor={item => item.id}
                contentContainerStyle={styles.listContainer}
                initialNumToRender={5}
                renderItem={({ item }) => <PostItem post={item} theme={theme} />}
            />
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    listContainer: { padding: 15, paddingBottom: 100 },
    createPostContainer: { padding: 15, borderBottomWidth: 1 },
    createPostInputRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    createPostInput: { flex: 1, minHeight: 45, borderRadius: 20, paddingHorizontal: 15, paddingTop: 12, paddingBottom: 12, fontSize: 16 },
    postButton: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 20, justifyContent: 'center' },
    // Image preview
    imagePreviewContainer: { marginTop: 12, borderRadius: 15, overflow: 'hidden', position: 'relative' },
    imagePreview: { width: '100%', height: 180, borderRadius: 15 },
    removeImageBtn: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
    // Toolbar
    toolbarRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    photoButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
    photoButtonText: { fontSize: 13, fontWeight: '600' },
    templateToggle: { flexDirection: 'row', alignItems: 'center' },
    templateToggleText: { fontSize: 13, fontWeight: 'bold' },
    templatesContainer: { flexDirection: 'row', gap: 10, marginTop: 10, flexWrap: 'wrap' },
    templateChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 15 },
    templateChipText: { color: '#000', fontSize: 13, fontWeight: 'bold' },
    // Post card
    postContainer: { padding: 15, marginBottom: 15, borderRadius: 16, borderWidth: 1 },
    postHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    avatarText: { fontSize: 18, fontWeight: 'bold', color: '#000' },
    headerTextContainer: { flex: 1 },
    userName: { fontSize: 16, fontWeight: 'bold' },
    timestamp: { fontSize: 12, marginTop: 2 },
    postContent: { fontSize: 15, lineHeight: 22, marginBottom: 12 },
    postImage: { width: '100%', height: 220, borderRadius: 15, marginBottom: 12 },
    templateBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginBottom: 12 },
    templateText: { fontSize: 12, fontWeight: 'bold' },
    postActions: { flexDirection: 'row', gap: 20 },
    actionButton: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    actionText: { fontSize: 15 },
    commentsSection: { marginTop: 15, paddingTop: 15, borderTopWidth: StyleSheet.hairlineWidth },
    commentRow: { marginBottom: 10 },
    commentText: { fontSize: 14, lineHeight: 20 },
    commentInputRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 10 },
    commentInput: { flex: 1, height: 40, borderRadius: 20, paddingHorizontal: 15, borderWidth: 1 },
    sendButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
