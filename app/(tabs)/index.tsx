import React, { useState, useRef, useEffect } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, TextInput, Switch, Image, Alert, TouchableWithoutFeedback, Keyboard, KeyboardAvoidingView, Platform, Modal } from 'react-native';
import { Calendar, LocaleConfig } from 'react-native-calendars';
import { Check, Circle, Eye, EyeOff, Pencil } from 'lucide-react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { useOnboardingTarget } from '@/hooks/useOnboardingTarget';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { collection, addDoc, query, where, onSnapshot, doc, updateDoc, deleteDoc, getDoc } from 'firebase/firestore';
import { db, auth } from '@/firebaseConfig';
import { useOnboardingStore } from '@/store/useOnboardingStore';

LocaleConfig.locales['tr'] = {
  monthNames: [
    'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
  ],
  monthNamesShort: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
  dayNames: ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'],
  dayNamesShort: ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'],
  today: 'Bugün'
};
LocaleConfig.defaultLocale = 'tr';

const TaskItemSwipeable = ({ item, index, theme, toggleTask, removeTask, onEdit, isMainOnboardingActive, currentStep }: any) => {
  const swipeableRef = useRef<Swipeable>(null);
  const targetId = index === 0 ? 'onboarding-task-item-0' : `task-item-${index}`;
  const targetRef = useOnboardingTarget(targetId);

  const handleEdit = () => {
    swipeableRef.current?.close();
    onEdit(item);
  };

  const handleDelete = () => {
    Alert.alert(
      "Bu görevi silmek istediğine emin misin?",
      "",
      [
        {
          text: "İptal",
          style: "cancel",
          onPress: () => {
            swipeableRef.current?.close();
          }
        },
        {
          text: "Sil",
          style: "destructive",
          onPress: () => {
            removeTask(item.id);
          }
        }
      ]
    );
  };

  const renderRightActions = () => {
    return (
      <TouchableOpacity
        style={styles.deleteAction}
        onPress={handleDelete}
      >
        <Image
          source={require('@/assets/images/bin.png')}
          style={{ width: 28, height: 28 }}
          resizeMode="contain"
        />
      </TouchableOpacity>
    );
  };

  const renderLeftActions = () => {
    return (
      <TouchableOpacity
        style={styles.editAction}
        onPress={handleEdit}
      >
        <Pencil size={24} color="#FFF" />
      </TouchableOpacity>
    );
  };

  useEffect(() => {
    if (isMainOnboardingActive && currentStep === 1 && index === 0) {
      let cancelled = false;
      const animate = async () => {
        await new Promise(r => setTimeout(r, 600));
        if (cancelled) return;
        swipeableRef.current?.openRight();
        
        await new Promise(r => setTimeout(r, 800));
        if (cancelled) return;
        swipeableRef.current?.close();
        
        await new Promise(r => setTimeout(r, 600));
        if (cancelled) return;
        swipeableRef.current?.openLeft();
        
        await new Promise(r => setTimeout(r, 800));
        if (cancelled) return;
        swipeableRef.current?.close();
      };
      animate();
      return () => { cancelled = true; };
    }
  }, [isMainOnboardingActive, currentStep, index]);

  return (
    <Swipeable
      ref={swipeableRef}
      renderRightActions={renderRightActions}
      renderLeftActions={renderLeftActions}
      containerStyle={styles.swipeableContainer}
      overshootRight={false}
      overshootLeft={false}
    >
      <View ref={targetRef} collapsable={false}>
        <TouchableOpacity
          style={[styles.taskItem, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() => toggleTask(item.id, item.completed)}
        >
        <View style={styles.taskIcon}>
          {item.completed ?
            <Check size={24} color={theme.icon} /> :
            <Circle size={24} color={theme.border} />
          }
        </View>
        <Text style={[
          styles.taskText,
          { color: item.completed ? theme.icon : theme.text },
          item.completed && styles.taskTextCompleted
        ]}>
          {item.title}
        </Text>
      </TouchableOpacity>
      </View>
    </Swipeable>
  );
};

export default function CalendarScreen() {
  const taskInputRef = useOnboardingTarget('onboarding-task-input');
  const taskListRef = useOnboardingTarget('onboarding-task-list');

  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];
  
  const isMainOnboardingActive = useOnboardingStore(s => s.isMainOnboardingActive);
  const currentStep = useOnboardingStore(s => s.currentStep);
  const nextStep = useOnboardingStore(s => s.nextStep);

  const today = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState(today);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [isAddModalVisible, setIsAddModalVisible] = useState(false);
  const [tasks, setTasks] = useState<any[]>([]);

  // Edit State
  const [isEditModalVisible, setIsEditModalVisible] = useState(false);
  const [editingTask, setEditingTask] = useState<any>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState('');

  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;

    const unsubscribeAuth = auth.onAuthStateChanged((user) => {
      // Önceki aboneliği temizle
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      if (!user) {
        setTasks([]);
        return;
      }

      // Sadece kullanıcı login olduktan sonra sorguyu başlat
      const q = query(
        collection(db, 'users', user.uid, 'todos')
      );

      unsubscribeSnapshot = onSnapshot(q, (snapshot) => {
        const tasksData = snapshot.docs.map(docSnap => ({
          id: docSnap.id,
          ...docSnap.data()
        }));
        setTasks(tasksData);
      }, (error) => {
        console.log("Dinleyici yetki hatası (göz ardı edilebilir):", error.message);
      });
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, []);

  const toggleTask = async (id: string, currentCompleted: boolean) => {
    try {
      if (!auth.currentUser) return;
      await updateDoc(doc(db, 'users', auth.currentUser.uid, 'todos', id), {
        completed: !currentCompleted
      });
    } catch (error) {
      console.error("Error updating task: ", error);
      Alert.alert("Hata", "Görev güncellenemedi.");
    }
  };

  const removeTask = async (id: string) => {
    try {
      if (!auth.currentUser) return;
      await deleteDoc(doc(db, 'users', auth.currentUser.uid, 'todos', id));
    } catch (error) {
      console.error("Error deleting task: ", error);
      Alert.alert("Hata", "Görev silinemedi.");
    }
  };

  const handleEditSubmit = async () => {
    if (!editingTaskTitle.trim() || !editingTask) return;
    try {
      if (!auth.currentUser) return;
      await updateDoc(doc(db, 'users', auth.currentUser.uid, 'todos', editingTask.id), {
        title: editingTaskTitle.trim()
      });
      setIsEditModalVisible(false);
      setEditingTask(null);
      setEditingTaskTitle('');
    } catch (error) {
      console.error("Error updating task: ", error);
      Alert.alert("Hata", "Görev güncellenemedi.");
    }
  };

  const openEditModal = (task: any) => {
    setEditingTask(task);
    setEditingTaskTitle(task.title);
    setIsEditModalVisible(true);
  };

  const selectedDateTasks = tasks.filter((t) => t.date === selectedDate);

  // Format for calendar: mark days with tasks
  const markedDates = tasks.reduce((acc, task) => {
    acc[task.date] = {
      marked: true,
      dotColor: theme.accent,
      selected: task.date === selectedDate,
      selectedColor: theme.primary,
    };
    return acc;
  }, {} as any);

  // Ensure selected date is styled even if it has no tasks
  if (!markedDates[selectedDate]) {
    markedDates[selectedDate] = { selected: true, selectedColor: theme.primary };
  }

  const handleAddTask = async () => {
    if (!newTaskTitle.trim()) return;

    if (!auth.currentUser) {
      Alert.alert("Hata", "Lütfen giriş yapın.");
      return;
    }

    const uid = auth.currentUser.uid;
    let userData = {
      email: auth.currentUser.email || '',
      displayName: auth.currentUser.displayName || '',
      username: ''
    };

    try {
      // Optional: fetch extra details from users/{uid}
      const userDocRef = doc(db, 'users', uid);
      const userDocSnap = await getDoc(userDocRef);
      if (userDocSnap.exists()) {
         const data = userDocSnap.data();
         userData.username = data.username || '';
         if (!userData.email) userData.email = data.email || '';
         if (!userData.displayName) userData.displayName = data.displayName || '';
      }

      await addDoc(collection(db, 'users', uid, 'todos'), {
        title: newTaskTitle.trim(),
        date: selectedDate, // 'YYYY-MM-DD'
        completed: false,
        createdAt: new Date().toISOString(),
        uid: uid,
        email: userData.email,
        displayName: userData.displayName,
        username: userData.username
      });
      setNewTaskTitle('');
      setIsAddModalVisible(false);

      if (isMainOnboardingActive && currentStep === 0) {
        setTimeout(() => {
          nextStep();
        }, 500);
      }
    } catch (error) {
      console.error("Error adding task: ", error);
      Alert.alert("Hata", "Görev eklenirken bir hata oluştu.");
    }
  };

  useEffect(() => {
    let cancelled = false;
    let typeInterval: NodeJS.Timeout;

    if (isMainOnboardingActive && currentStep === 0 && isAddModalVisible) {
      const text = "Colab Flora'ya Hoşgeldiniz";
      let i = 0;
      setNewTaskTitle('');
      
      // Modal açıldıktan hemen sonra tatlı bir gecikmeyle yazmaya başla
      setTimeout(() => {
        if (cancelled) return;
        typeInterval = setInterval(() => {
          if (cancelled) {
             clearInterval(typeInterval);
             return;
          }
          setNewTaskTitle(text.substring(0, i + 1));
          i++;
          if (i === text.length) {
            clearInterval(typeInterval);
          }
        }, 120); 
      }, 400); 
    }
    return () => { 
        cancelled = true; 
        if (typeInterval) clearInterval(typeInterval); 
    };
  }, [isMainOnboardingActive, currentStep, isAddModalVisible]);

  const formatHeaderTitle = (dateString: string) => {
    if (dateString === today) return "Bugün Ne Yapıyoruz?";

    const parts = dateString.split('-');
    if (parts.length === 3) {
      const year = parts[0];
      const monthIndex = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);

      const monthNames = [
        'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
      ];
      return `${day} ${monthNames[monthIndex]} ${year} Hedefleri`;
    }
    return `${dateString} Hedefleri`;
  };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Calendar
          current={today}
          onDayPress={(day: any) => setSelectedDate(day.dateString)}
          markedDates={markedDates}
          theme={{
            calendarBackground: theme.card,
            textSectionTitleColor: theme.text,
            selectedDayBackgroundColor: theme.primary,
            selectedDayTextColor: '#000',
            todayTextColor: theme.accent,
            dayTextColor: theme.text,
            textDisabledColor: theme.border,
            dotColor: theme.accent,
            selectedDotColor: '#ffffff',
            arrowColor: theme.accent,
            monthTextColor: theme.text,
            textDayFontWeight: '500',
            textMonthFontWeight: 'bold',
            textDayHeaderFontWeight: '500',
            textDayFontSize: 16,
            textMonthFontSize: 18,
            textDayHeaderFontSize: 14
          }}
          style={styles.calendar}
        />

        <View style={styles.tasksContainer}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {formatHeaderTitle(selectedDate)}
          </Text>

          <View style={styles.inputRow}>
            <TouchableOpacity
              ref={taskInputRef}
              style={[styles.input, { borderColor: theme.border, justifyContent: 'center' }]}
              onPress={() => setIsAddModalVisible(true)}
            >
              <Text style={{ color: theme.icon, fontSize: 16 }}>Yeni bir görev ekle...</Text>
            </TouchableOpacity>
          </View>

          <View collapsable={false} ref={taskListRef} style={{ flex: 1 }}>
          <FlatList
            data={selectedDateTasks}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 20 }}
            renderItem={({ item, index }) => (
              <TaskItemSwipeable
                item={item}
                index={index}
                theme={theme}
                toggleTask={toggleTask}
                removeTask={removeTask}
                onEdit={openEditModal}
                isMainOnboardingActive={isMainOnboardingActive}
                currentStep={currentStep}
              />
            )}
            ListEmptyComponent={() => (
              <Text style={[styles.emptyText, { color: theme.icon }]}>Bu gün için henüz bir hedefin yok. Çiçeklerin için çalışmaya başla!</Text>
            )}
          />
          </View>
        </View>

        <Modal
          visible={isAddModalVisible}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setIsAddModalVisible(false)}
        >
          <TouchableWithoutFeedback onPress={() => { Keyboard.dismiss(); setIsAddModalVisible(false); }}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
              <TouchableWithoutFeedback onPress={() => { }}>
                <KeyboardAvoidingView
                  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                  style={{
                    backgroundColor: theme.card,
                    padding: 20,
                    borderTopLeftRadius: 20,
                    borderTopRightRadius: 20,
                    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
                  }}
                >
                  <Text style={{ fontSize: 18, fontWeight: 'bold', color: theme.text, marginBottom: 15 }}>
                    {formatHeaderTitle(selectedDate)}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TextInput
                      style={[styles.input, { borderColor: theme.border, color: theme.text, marginBottom: 0 }]}
                      placeholder="Görev adı..."
                      placeholderTextColor={theme.icon}
                      value={newTaskTitle}
                      onChangeText={setNewTaskTitle}
                      onSubmitEditing={handleAddTask}
                      autoFocus={true}
                    />
                    <TouchableOpacity
                      style={[styles.addButton, { backgroundColor: theme.accent, paddingVertical: 12, marginLeft: 10 }]}
                      onPress={handleAddTask}
                    >
                      <Text style={styles.addButtonText}>Ekle</Text>
                    </TouchableOpacity>
                  </View>
                </KeyboardAvoidingView>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>

        {/* Edit Task Modal */}
        <Modal
          visible={isEditModalVisible}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setIsEditModalVisible(false)}
        >
          <TouchableWithoutFeedback onPress={() => { Keyboard.dismiss(); setIsEditModalVisible(false); }}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
              <TouchableWithoutFeedback onPress={() => { }}>
                <KeyboardAvoidingView
                  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                  style={{
                    backgroundColor: theme.card,
                    padding: 20,
                    borderTopLeftRadius: 20,
                    borderTopRightRadius: 20,
                    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
                  }}
                >
                  <Text style={{ fontSize: 18, fontWeight: 'bold', color: theme.text, marginBottom: 15 }}>
                    Görevi Düzenle
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TextInput
                      style={[styles.input, { borderColor: theme.border, color: theme.text, marginBottom: 0 }]}
                      placeholder="Görev adı..."
                      placeholderTextColor={theme.icon}
                      value={editingTaskTitle}
                      onChangeText={setEditingTaskTitle}
                      onSubmitEditing={handleEditSubmit}
                      autoFocus={true}
                    />
                    <TouchableOpacity
                      style={[styles.addButton, { backgroundColor: '#3B82F6', paddingVertical: 12, marginLeft: 10 }]}
                      onPress={handleEditSubmit}
                    >
                      <Text style={styles.addButtonText}>Kaydet</Text>
                    </TouchableOpacity>
                  </View>
                </KeyboardAvoidingView>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
      </View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  calendar: {
    marginBottom: 10,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  tasksContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  inputRow: {
    flexDirection: 'row',
    marginBottom: 15,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 10,
    marginRight: 10,
    fontSize: 16,
  },
  addButton: {
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  addButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  taskItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
  },
  swipeableContainer: {
    marginBottom: 10,
  },
  deleteAction: {
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    width: 75,
    borderRadius: 12,
    marginLeft: 10,
  },
  editAction: {
    backgroundColor: '#EAB308', /* Yellow color for edit */
    justifyContent: 'center',
    alignItems: 'center',
    width: 75,
    borderRadius: 12,
    marginRight: 10,
  },
  taskIcon: {
    marginRight: 15,
  },
  taskText: {
    fontSize: 16,
    flex: 1,
  },
  taskTextCompleted: {
    textDecorationLine: 'line-through',
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 20,
    fontSize: 16,
    fontStyle: 'italic',
  }
});
